import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CancelPlatformSubscriptionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  confirmName: string;
}
