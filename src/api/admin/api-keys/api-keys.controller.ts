import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CreateApiKeyDto, UpdateApiKeyDto } from './api-keys.dto';
import { ApiKeysService } from './api-keys.service';

@ApiTags('api-keys')
@ApiBearerAuth()
@Controller({ path: 'api-keys', version: '1' })
export class ApiKeysController {
  constructor(private readonly keys: ApiKeysService) {}

  @Post()
  @ApiOperation({ summary: 'Create a key. The key is shown only in this response; only its hash is stored.' })
  create(@Body() body: CreateApiKeyDto) {
    return this.keys.create(body);
  }

  @Get()
  @ApiOperation({ summary: 'List keys (without the keys themselves)' })
  list() {
    return this.keys.list();
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.keys.get(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Change name, scopes, limit, origins or expiry. Takes effect at once.' })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateApiKeyDto) {
    return this.keys.update(id, body);
  }

  @Delete(':id')
  @HttpCode(200)
  @ApiOperation({ summary: 'Revoke a key. Takes effect at once; the record is kept for audit.' })
  revoke(@Param('id', ParseUUIDPipe) id: string) {
    return this.keys.revoke(id);
  }
}
