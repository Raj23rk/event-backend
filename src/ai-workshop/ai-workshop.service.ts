import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import Razorpay from 'razorpay';
import * as crypto from 'crypto';
import {
  AiWorkshopRegistration,
  AiWorkshopRegistrationDocument,
} from './schemas/ai-workshop-registration.schema';
import {
  ConfirmAiWorkshopPaymentDto,
  CreateAiWorkshopRegistrationDto,
  VerifyAiWorkshopRazorpayDto,
} from './dto/ai-workshop.dto';

const FEE_PER_PERSON = 777;

@Injectable()
export class AiWorkshopService {
  private razorpay: Razorpay | null = null;

  constructor(
    @InjectModel(AiWorkshopRegistration.name)
    private readonly registrationModel: Model<AiWorkshopRegistrationDocument>,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  private getRazorpay(): Razorpay {
    if (this.razorpay) return this.razorpay;
    const keyId =
      this.configService?.get<string>('RAZORPAY_KEY_ID') ||
      process.env.RAZORPAY_KEY_ID ||
      process.env.VITE_RAZORPAY_KEY_ID;
    const keySecret =
      this.configService?.get<string>('RAZORPAY_KEY_SECRET') ||
      process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
      throw new BadRequestException(
        'Razorpay credentials are not configured on the server. Please add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to Environment Variables in Render Dashboard.',
      );
    }
    this.razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    return this.razorpay;
  }

  /**
   * Generates the next sequential workshop code: WG_AI_001, WG_AI_002, ...
   */
  private async generateNextWorkshopCode(): Promise<string> {
    const existing = await this.registrationModel
      .find({ registrationCode: { $regex: /^WG_AI_\d+$/ } })
      .select('registrationCode')
      .lean()
      .exec();

    let maxNum = 0;
    for (const item of existing) {
      if (!item.registrationCode) continue;
      const num = parseInt(item.registrationCode.replace('WG_AI_', ''), 10);
      if (!Number.isNaN(num) && num > maxNum) {
        maxNum = num;
      }
    }
    const nextNum = maxNum + 1;
    return `WG_AI_${String(nextNum).padStart(3, '0')}`;
  }

  async createRegistration(dto: CreateAiWorkshopRegistrationDto): Promise<AiWorkshopRegistration> {
    const count = Math.max(1, Number(dto.attendeeCount) || 1);
    const totalAmount = count * FEE_PER_PERSON;
    const randomPart = Math.floor(100000 + Math.random() * 900000);
    const bookingRef = `REF-AI-${Date.now().toString().slice(-6)}-${randomPart}`;

    const created = new this.registrationModel({
      name: dto.name.trim(),
      mobile: dto.mobile.trim(),
      email: dto.email?.trim() || '',
      companyName: dto.companyName.trim(),
      role: dto.role.trim(),
      attendeeCount: count,
      feePerPerson: FEE_PER_PERSON,
      totalAmount,
      bookingRef,
      paymentStatus: 'pending',
      notes: dto.notes?.trim() || '',
    });

    return created.save();
  }

  async createRazorpayOrder(registrationId: string) {
    const reg = await this.registrationModel.findById(registrationId).exec();
    if (!reg) {
      throw new NotFoundException('Workshop registration not found.');
    }

    const rzp = this.getRazorpay();
    const keyId = process.env.RAZORPAY_KEY_ID || process.env.VITE_RAZORPAY_KEY_ID;
    if (reg.paymentStatus === 'pending') {
      reg.feePerPerson = FEE_PER_PERSON;
      reg.totalAmount = reg.attendeeCount * FEE_PER_PERSON;
    }
    const amountPaise = reg.totalAmount * 100;

    try {
      const order = await rzp.orders.create({
        amount: amountPaise,
        currency: 'INR',
        receipt: reg.bookingRef,
        notes: {
          registrationId: String(reg._id),
          name: reg.name,
          mobile: reg.mobile,
          companyName: reg.companyName,
          role: reg.role,
          attendeeCount: String(reg.attendeeCount),
        },
      });

      reg.razorpayOrderId = order.id;
      await reg.save();

      return {
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        keyId,
        registrationId: String(reg._id),
        name: reg.name,
        email: reg.email || '',
        mobile: reg.mobile,
      };
    } catch (err: any) {
      throw new BadRequestException(err?.message || 'Failed to create Razorpay order.');
    }
  }

  async verifyRazorpayPayment(dto: VerifyAiWorkshopRazorpayDto): Promise<AiWorkshopRegistration> {
    const reg = await this.registrationModel.findById(dto.registrationId).exec();
    if (!reg) {
      throw new NotFoundException('Workshop registration not found.');
    }

    const secret = process.env.RAZORPAY_KEY_SECRET || '';
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(`${dto.razorpay_order_id}|${dto.razorpay_payment_id}`)
      .digest('hex');

    if (expectedSignature !== dto.razorpay_signature) {
      throw new BadRequestException('Invalid Razorpay payment signature.');
    }

    if (!reg.registrationCode) {
      reg.registrationCode = await this.generateNextWorkshopCode();
    }
    reg.paymentStatus = 'paid';
    reg.paymentMethod = 'Razorpay Online';
    reg.transactionId = dto.razorpay_payment_id;
    reg.razorpayOrderId = dto.razorpay_order_id;
    reg.razorpayPaymentId = dto.razorpay_payment_id;
    reg.razorpaySignature = dto.razorpay_signature;
    reg.paidAt = new Date();

    return reg.save();
  }

  async confirmManualPayment(dto: ConfirmAiWorkshopPaymentDto): Promise<AiWorkshopRegistration> {
    const reg = await this.registrationModel.findById(dto.registrationId).exec();
    if (!reg) {
      throw new NotFoundException('Workshop registration not found.');
    }

    if (!reg.registrationCode) {
      reg.registrationCode = await this.generateNextWorkshopCode();
    }

    const randomSuffix = Math.floor(100000 + Math.random() * 900000);
    reg.paymentStatus = 'paid';
    reg.paymentMethod = dto.paymentMethod || 'UPI Direct (9344337331)';
    reg.transactionId = dto.transactionId?.trim() || `TXN-AI-${randomSuffix}`;
    reg.paidAt = new Date();

    return reg.save();
  }

  async findAll(query: {
    search?: string;
    paymentStatus?: string;
    checkedIn?: string;
  } = {}): Promise<AiWorkshopRegistration[]> {
    const filter: Record<string, any> = {};
    if (query.paymentStatus && query.paymentStatus !== 'all') {
      filter.paymentStatus = query.paymentStatus;
    }
    if (query.checkedIn === 'true') {
      filter.checkedIn = true;
    } else if (query.checkedIn === 'false') {
      filter.checkedIn = false;
    }
    if (query.search) {
      filter.$or = [
        { registrationCode: { $regex: query.search, $options: 'i' } },
        { name: { $regex: query.search, $options: 'i' } },
        { mobile: { $regex: query.search, $options: 'i' } },
        { companyName: { $regex: query.search, $options: 'i' } },
        { role: { $regex: query.search, $options: 'i' } },
        { transactionId: { $regex: query.search, $options: 'i' } },
      ];
    }

    return this.registrationModel.find(filter).sort({ createdAt: -1 }).exec();
  }

  async getStats() {
    const all = await this.registrationModel.find().lean().exec();
    const paid = all.filter((r) => r.paymentStatus === 'paid');
    const pending = all.filter((r) => r.paymentStatus === 'pending');

    const totalRevenue = paid.reduce((sum, r) => sum + (r.totalAmount || 0), 0);
    const totalAttendeesPaid = paid.reduce((sum, r) => sum + (r.attendeeCount || 1), 0);
    const checkedInCount = paid
      .filter((r) => r.checkedIn)
      .reduce((sum, r) => sum + (r.attendeeCount || 1), 0);

    const roleBreakdown: Record<string, number> = {};
    for (const r of paid) {
      const key = r.role || 'Other';
      roleBreakdown[key] = (roleBreakdown[key] || 0) + (r.attendeeCount || 1);
    }

    return {
      totalRegistrations: all.length,
      paidCount: paid.length,
      pendingCount: pending.length,
      totalAttendeesPaid,
      totalRevenue,
      checkedInCount,
      feePerPerson: FEE_PER_PERSON,
      roleBreakdown,
    };
  }

  async toggleCheckIn(id: string): Promise<AiWorkshopRegistration> {
    const reg = await this.registrationModel.findById(id).exec();
    if (!reg) {
      throw new NotFoundException('Workshop registration not found.');
    }
    reg.checkedIn = !reg.checkedIn;
    reg.checkedInAt = reg.checkedIn ? new Date() : undefined;
    return reg.save();
  }

  async deleteRegistration(id: string): Promise<{ deleted: boolean }> {
    const result = await this.registrationModel.findByIdAndDelete(id).exec();
    if (!result) {
      throw new NotFoundException('Workshop registration not found.');
    }
    return { deleted: true };
  }
}
