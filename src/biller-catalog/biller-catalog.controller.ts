import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';

import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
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
import { UpdateBillerDto } from './dto/update-biller.dto';
import { UpdateServiceDto } from './dto/update-service.dto';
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

  @Get('billers')
    @ApiOperation({ summary: 'List all active billers' })
    @ApiOkResponse({ description: 'Active billers retrieved successfully' })
    listActiveBillers() {
    return this.billerCatalogService.listActiveBillers();
    }

    @Get('billers/:billerId/services')
    @ApiOperation({ summary: 'List active services for a biller' })
    @ApiParam({ name: 'billerId', format: 'uuid' })
    @ApiOkResponse({ description: 'Active biller services retrieved successfully' })
    listActiveBillerServices(
    @Param('billerId', ParseUUIDPipe) billerId: string,
    ) {
    return this.billerCatalogService.listActiveBillerServices(billerId);
    }

    @Patch('billers/:billerId')
@ApiOperation({ summary: 'Update biller metadata' })
@ApiParam({ name: 'billerId', format: 'uuid' })
@ApiBody({ type: UpdateBillerDto })
@ApiOkResponse({ description: 'Biller updated successfully' })
@ApiNotFoundResponse({ description: 'Biller not found' })
@ApiConflictResponse({ description: 'Biller name already exists' })
updateBiller(@Param('billerId', ParseUUIDPipe) billerId: string, @Body() input: UpdateBillerDto,) {
  return this.billerCatalogService.updateBiller(billerId, input);
}

@Patch('billers/:billerId/disable')
@ApiOperation({ summary: 'Disable a biller' })
@ApiParam({ name: 'billerId', format: 'uuid' })
@ApiOkResponse({ description: 'Biller disabled successfully' })
@ApiNotFoundResponse({ description: 'Biller not found' })
disableBiller(@Param('billerId', ParseUUIDPipe) billerId: string,) {
  return this.billerCatalogService.disableBiller(billerId);
}


@Patch('services/:serviceId')
@ApiOperation({ summary: 'Update service metadata' })
@ApiParam({ name: 'serviceId', format: 'uuid' })
@ApiBody({ type: UpdateServiceDto })
@ApiOkResponse({ description: 'Service updated successfully' })
@ApiNotFoundResponse({ description: 'Service not found' })
@ApiConflictResponse({ description: 'Service type already exists' })
updateService(@Param('serviceId', ParseUUIDPipe) serviceId: string, @Body() input: UpdateServiceDto,) {
  return this.billerCatalogService.updateService(serviceId, input);
}

@Patch('services/:serviceId/disable')
@ApiOperation({ summary: 'Disable a service' })
@ApiParam({ name: 'serviceId', format: 'uuid' })
@ApiOkResponse({ description: 'Service disabled successfully' })
@ApiNotFoundResponse({ description: 'Service not found' })
disableService(
  @Param('serviceId', ParseUUIDPipe) serviceId: string,
) {
  return this.billerCatalogService.disableService(serviceId);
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