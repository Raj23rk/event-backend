import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { AiWorkshopService } from './ai-workshop.service';
import {
  ConfirmAiWorkshopPaymentDto,
  CreateAiWorkshopRazorpayOrderDto,
  CreateAiWorkshopRegistrationDto,
  VerifyAiWorkshopRazorpayDto,
} from './dto/ai-workshop.dto';

@Controller('ai-workshop')
export class AiWorkshopController {
  constructor(private readonly aiWorkshopService: AiWorkshopService) {}

  @Post('register')
  async register(@Body() dto: CreateAiWorkshopRegistrationDto) {
    return this.aiWorkshopService.createRegistration(dto);
  }

  @Post('create-razorpay-order')
  async createRazorpayOrder(@Body() dto: CreateAiWorkshopRazorpayOrderDto) {
    return this.aiWorkshopService.createRazorpayOrder(dto.registrationId);
  }

  @Post('verify-razorpay-payment')
  async verifyRazorpayPayment(@Body() dto: VerifyAiWorkshopRazorpayDto) {
    return this.aiWorkshopService.verifyRazorpayPayment(dto);
  }

  @Post('confirm-payment')
  async confirmPayment(@Body() dto: ConfirmAiWorkshopPaymentDto) {
    return this.aiWorkshopService.confirmManualPayment(dto);
  }

  @Get('registrations')
  async findAll(
    @Query('search') search?: string,
    @Query('paymentStatus') paymentStatus?: string,
    @Query('checkedIn') checkedIn?: string,
  ) {
    return this.aiWorkshopService.findAll({ search, paymentStatus, checkedIn });
  }

  @Get('stats')
  async getStats() {
    return this.aiWorkshopService.getStats();
  }

  @Patch('check-in/:id')
  async toggleCheckIn(@Param('id') id: string) {
    return this.aiWorkshopService.toggleCheckIn(id);
  }

  @Delete('registrations/:id')
  async deleteRegistration(@Param('id') id: string) {
    return this.aiWorkshopService.deleteRegistration(id);
  }
}
