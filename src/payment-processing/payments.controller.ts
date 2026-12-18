import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { BillerCallbackService } from './biller-callback.service';
import { InquireBillDto, PayBillDto, TopUpNetCallbackDto } from './dto/payment.dto';
import { PaymentsService } from './payments.service';

/** Minimal view of the HTTP response; avoids a dependency on Express typings. */
interface StatusSetter {
  status(code: number): unknown;
}

@ApiTags('Payments')
@Controller()
export class PaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly callbacks: BillerCallbackService,
  ) {}

  @Post('payments/inquiry')
  @HttpCode(200)
  @ApiOperation({ summary: 'Look up the bill and show amount, service fee and total before paying' })
  inquire(@Body() body: InquireBillDto) {
    return this.payments.inquire(body);
  }

  @Post('payments')
  @ApiOperation({ summary: 'Pay a bill from the wallet (idempotent)' })
  @ApiHeader({ name: 'Idempotency-Key', required: true, description: 'Same key + same body returns the first result' })
  @ApiResponse({ status: 201, description: 'A new payment was created' })
  @ApiResponse({ status: 200, description: 'The key was already used; the original payment is returned' })
  @ApiResponse({ status: 409, description: 'The key was used with different request data' })
  async pay(
    @Headers('idempotency-key') idempotencyKey: string,
    @Body() body: PayBillDto,
    @Res({ passthrough: true }) res: StatusSetter,
  ) {
    const result = await this.payments.pay({ ...body, idempotencyKey });
    if (result.idempotentReplay) res.status(200);
    return result;
  }

  @Get('payments/:reference')
  @ApiOperation({ summary: 'Find a payment by reference and see its full state history (support, FR-20)' })
  get(@Param('reference') reference: string) {
    return this.payments.getByReference(reference);
  }

  @Post('callbacks/topupnet')
  @HttpCode(200)
  @ApiOperation({ summary: 'TopUpNet asynchronous result callback; duplicates are ignored' })
  @ApiHeader({ name: 'X-Callback-Token', required: false, description: 'Required when TOPUPNET_CALLBACK_SECRET is configured' })
  callback(@Body() body: TopUpNetCallbackDto, @Headers('x-callback-token') token?: string) {
    return this.callbacks.handleTopUpNet(body, token);
  }
}
