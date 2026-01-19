export type Unit = 'kg' | 'lb';
export type Currency = 'USD'; // Can extend to EUR/TRY later
export type ContactType = 'packer' | 'buyer';
export type FeeType = 'percent' | 'per_lb' | 'per_kg' | 'per_ton' | 'fixed';

export interface Contact {
  id: string;
  name: string;
  type: ContactType;
  country: string;
}

export interface ProductDetails {
  name: string; // e.g., Ceviz, Badem
  variety: string; // e.g., Chandler, NPX
  caliber: string; // e.g., Jumbo, 23/25
}

export interface BrokerageSettings {
  payer: 'packer' | 'buyer';
  feeType: FeeType;
  feeValue: number; // The %, or the $ amount
  extraFee: number; // e.g., +50 USD per load extra
  isPaid: boolean;
}

export interface Deal {
  id: string;
  date: string; // ISO date string
  contractNo: string;
  
  packerId: string;
  buyerId: string;
  
  product: ProductDetails;
  
  quantity: number;
  quantityUnit: Unit;
  containerCount: number;
  
  price: number;
  priceUnit: Unit; // Price per Kg or per Lb
  
  brokerage: BrokerageSettings;
  
  notes?: string;
  createdAt: number;
}

// Calculated fields for display/analytics
export interface DealFinancials {
  totalWeightKg: number;
  totalWeightLbs: number;
  totalValueUsd: number;
  brokerageAmountUsd: number;
}