import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type AiWorkshopRegistrationDocument = AiWorkshopRegistration & Document;

@Schema({ timestamps: true })
export class AiWorkshopRegistration {
  @Prop({ required: true, unique: true, index: true })
  bookingRef: string;

  @Prop({ required: false, unique: true, sparse: true, index: true })
  registrationCode?: string; // Automatically generated on payment success: WG_AI_001, WG_AI_002...

  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, trim: true })
  mobile: string;

  @Prop({ required: false, trim: true, lowercase: true, default: '' })
  email?: string;

  @Prop({ required: true, trim: true })
  companyName: string;

  @Prop({ required: true, trim: true })
  role: string;

  @Prop({ required: true, min: 1, default: 1 })
  attendeeCount: number;

  @Prop({ required: true, default: 777 })
  feePerPerson: number;

  @Prop({ required: true, default: 777 })
  totalAmount: number;

  @Prop({ required: true, default: 'pending', enum: ['pending', 'paid', 'failed'] })
  paymentStatus: 'pending' | 'paid' | 'failed';

  @Prop({ required: false, default: '' })
  paymentMethod: string;

  @Prop({ required: false, default: '' })
  transactionId: string;

  @Prop({ required: false, default: '' })
  razorpayOrderId?: string;

  @Prop({ required: false, default: '' })
  razorpayPaymentId?: string;

  @Prop({ required: false, default: '' })
  razorpaySignature?: string;

  @Prop({ required: false })
  paidAt?: Date;

  @Prop({ required: false, default: false })
  checkedIn: boolean;

  @Prop({ required: false })
  checkedInAt?: Date;

  @Prop({ required: false, default: '' })
  notes?: string;
}

export const AiWorkshopRegistrationSchema = SchemaFactory.createForClass(AiWorkshopRegistration);
