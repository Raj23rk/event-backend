import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AiWorkshopController } from './ai-workshop.controller';
import { AiWorkshopService } from './ai-workshop.service';
import {
  AiWorkshopRegistration,
  AiWorkshopRegistrationSchema,
} from './schemas/ai-workshop-registration.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: AiWorkshopRegistration.name, schema: AiWorkshopRegistrationSchema },
    ]),
  ],
  controllers: [AiWorkshopController],
  providers: [AiWorkshopService],
  exports: [AiWorkshopService],
})
export class AiWorkshopModule {}
