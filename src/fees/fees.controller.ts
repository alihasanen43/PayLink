import {
  Controller,
  Get,
  Query,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { FeeCalculatorService, FeeQuote } from './fee-calculator.service';
import { FeeQuoteQueryDto } from './dto/fee-quote-query.dto';

@ApiTags('fees')
@Controller('fees')
@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
export class FeesController {
  constructor(private readonly feeCalculator: FeeCalculatorService) {}

  @Get('quote')
  @ApiOperation({ summary: 'Quote a biller service fee' })
  @ApiQuery({
    name: 'billerServiceId',
    type: String,
    description: 'Biller service UUID',
  })
  @ApiQuery({
    name: 'amount',
    type: String,
    example: '100.00',
    description: 'Positive amount with at most two decimal places',
  })
  @ApiOkResponse({
    schema: {
      example: { amount: '100.00', fee: '2.50', total: '102.50' },
    },
  })
  @ApiBadRequestResponse({ description: 'Invalid biller service or amount' })
  quote(@Query() query: FeeQuoteQueryDto): Promise<FeeQuote> {
    return this.feeCalculator.quote(query.billerServiceId, query.amount);
  }
}
