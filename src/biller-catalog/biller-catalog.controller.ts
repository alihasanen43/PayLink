import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';

import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';

import { BillerCatalogService } from './biller-catalog.service';

import { CreateBillerDto } from './dto/create-biller.dto';
import { CreateServiceDto } from './dto/create-service.dto';
import { AddServiceToBillerDto } from './dto/add-service-to-biller.dto';
import { CreateServiceInputFieldDto } from './dto/create-service-input-field.dto';

@ApiTags('biller-catalog')
@Controller('biller-catalog')
@UsePipes(new ValidationPipe({ transform: true, whitelist: true }))
export class BillerCatalogController {
  constructor(
    private readonly billerCatalogService: BillerCatalogService,
  ) {}

  @Post('billers')
  @ApiOperation({ summary: 'Create a new biller' })
  @ApiBody({ type: CreateBillerDto })
  @ApiCreatedResponse({ description: 'Biller successfully created' })
  @ApiConflictResponse({ description: 'Biller name already exists' })
  @ApiBadRequestResponse({ description: 'Invalid biller data' })
  createBiller(@Body() input: CreateBillerDto) {
    return this.billerCatalogService.createBiller(input);
  }

  @Post('services')
  @ApiOperation({ summary: 'Create a new service' })
  @ApiBody({ type: CreateServiceDto })
  @ApiCreatedResponse({ description: 'Service successfully created' })
  @ApiConflictResponse({ description: 'Service type already exists' })
  createService(@Body() input: CreateServiceDto) {
    return this.billerCatalogService.createService(input);
  }

  @Post('billers/:billerId/services')
  @ApiOperation({ summary: 'Associate a service with a biller' })
  @ApiParam({ name: 'billerId', format: 'uuid' })
  @ApiBody({ type: AddServiceToBillerDto })
  @ApiCreatedResponse({ description: 'Service associated with biller' })
  @ApiBadRequestResponse({ description: 'Invalid amount range or UUID' })
  @ApiConflictResponse({ description: 'Service already associated' })
  addServiceToBiller(
    @Param('billerId', ParseUUIDPipe) billerId: string,
    @Body() input: AddServiceToBillerDto,
  ) {
    return this.billerCatalogService.addServiceToBiller({
      ...input,
      billerId,
    });
  }

  @Post('input-fields')
  @ApiOperation({ summary: 'Create a service input field' })
  @ApiBody({ type: CreateServiceInputFieldDto })
  @ApiCreatedResponse({ description: 'Input field successfully created' })
  createServiceInputField(
    @Body() input: CreateServiceInputFieldDto,
  ) {
    return this.billerCatalogService.createServiceInputField(input);
  }

  @Get('biller-services/:billerServiceId/input-fields')
  @ApiOperation({ summary: 'Get input fields for a biller service' })
  @ApiParam({ name: 'billerServiceId', format: 'uuid' })
  @ApiOkResponse({ description: 'Ordered list of service input fields' })
  getServiceInputFields(
    @Param('billerServiceId', ParseUUIDPipe) billerServiceId: string,
  ) {
    return this.billerCatalogService.getServiceInputFields(billerServiceId);
  }
}