import { Deal, DealFinancials } from './types';
import { Blob } from '@google/genai';

export const KG_TO_LB = 2.20462;

export const generateId = (): string => {
  return Math.random().toString(36).substring(2, 9);
};

export const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
};

export const formatNumber = (num: number): string => {
  return new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(num);
};

export const formatBytes = (bytes: number, decimals = 2) => {
    if (!+bytes) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
};

export const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      // Remove data url prefix (e.g. "data:image/jpeg;base64,")
      const base64 = result.split(',')[1];
      resolve(base64);
    };
    reader.onerror = error => reject(error);
  });
};

export const calculateDealFinancials = (deal: Deal): DealFinancials => {
  let totalWeightKg = 0;
  let totalWeightLbs = 0;

  // 1. Calculate Standardized Weights
  if (deal.quantityUnit === 'kg') {
    totalWeightKg = deal.quantity;
    totalWeightLbs = deal.quantity * KG_TO_LB;
  } else {
    totalWeightLbs = deal.quantity;
    totalWeightKg = deal.quantity / KG_TO_LB;
  }

  // 2. Calculate Total Contract Value
  let totalValueUsd = 0;
  if (deal.priceUnit === 'kg') {
    totalValueUsd = totalWeightKg * deal.price;
  } else {
    // Price per lb
    totalValueUsd = totalWeightLbs * deal.price;
  }

  // 3. Calculate Brokerage
  let brokerageAmountUsd = 0;
  const { feeType, feeValue, extraFee } = deal.brokerage;

  switch (feeType) {
    case 'percent':
      brokerageAmountUsd = totalValueUsd * (feeValue / 100);
      break;
    case 'per_lb':
      brokerageAmountUsd = totalWeightLbs * feeValue;
      break;
    case 'per_kg':
      brokerageAmountUsd = totalWeightKg * feeValue;
      break;
    case 'per_ton':
      // Metric ton (1000kg)
      brokerageAmountUsd = (totalWeightKg / 1000) * feeValue;
      break;
    case 'fixed':
      brokerageAmountUsd = feeValue;
      break;
  }

  // Add extra fee (flat amount)
  brokerageAmountUsd += (extraFee || 0);

  return {
    totalWeightKg,
    totalWeightLbs,
    totalValueUsd,
    brokerageAmountUsd,
  };
};

export const calculateEffectivePercentage = (financials: DealFinancials): string => {
  if (financials.totalValueUsd <= 0) return '0.00';
  const percent = (financials.brokerageAmountUsd / financials.totalValueUsd) * 100;
  return percent.toFixed(2);
};

export const generateShareText = (deal: Deal, packerName: string, buyerName: string, financials: DealFinancials): string => {
  return `📢 *BROKER DOĞRULAMASI*\n\n` +
         `📅 Tarih: ${formatDate(deal.date)}\n` +
         `🏭 Tedarikçi: ${packerName}\n` +
         `🛒 Alıcı: ${buyerName}\n` +
         `📦 Ürün: ${deal.product.name} ${deal.product.variety || ''} ${deal.product.caliber || ''}\n` +
         `⚖️ Miktar: ${formatNumber(deal.quantity)} ${deal.quantityUnit.toUpperCase()} (${deal.containerCount} Konteyner)\n` +
         `💲 Fiyat: ${formatCurrency(deal.price)} / ${deal.priceUnit}\n` +
         (deal.notes ? `🗒️ Not: ${deal.notes}\n` : '') +
         `📝 Kontrat No: ${deal.contractNo || '-'}\n\n` +
         `🤝 İşleminiz hayırlı olsun.`;
};

export const formatDate = (dateStr: string): string => {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
};

/* --- AUDIO HELPERS FOR LIVE API --- */

export function base64ToUint8Array(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number = 24000,
  numChannels: number = 1,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

export function createBlob(data: Float32Array): Blob {
  const l = data.length;
  const int16 = new Int16Array(l);
  for (let i = 0; i < l; i++) {
    // Clamp values to [-1, 1] range to avoid distortion before converting
    const s = Math.max(-1, Math.min(1, data[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
  }
  return {
    data: uint8ArrayToBase64(new Uint8Array(int16.buffer)),
    mimeType: 'audio/pcm;rate=16000',
  };
}