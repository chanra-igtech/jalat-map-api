import { Controller, Get, Header, HttpStatus, Param, Res, StreamableFile } from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';

import { ApiErrors, RawResponse } from '@common';
import { COMMON_PLACES_TILE_LAYER, COMMON_PLACES_TILE_MIN_ZOOM } from '@repositories';
import { TileParamsDto } from './common-places.dto';
import { CommonPlacesService } from './common-places.service';

/** Public, like the base map's tiles (no API key): the styles load it as a vector source. */
@ApiTags('map')
@Controller({ path: 'common-places', version: '1' })
export class CommonPlacesController {
  constructor(private readonly commonPlaces: CommonPlacesService) {}

  @Get('tiles/:z/:x/:y')
  @RawResponse()
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({
    summary: "Jalat's common places as a vector tile (public, no API key)",
    description:
      `Mapbox Vector Tile, layer \`${COMMON_PLACES_TILE_LAYER}\` with points and properties \`id\` and \`name\`. ` +
      `Tiles below zoom ${COMMON_PLACES_TILE_MIN_ZOOM} are empty. Clients normally use it through the map styles ` +
      '(`{PUBLIC_URL}/tiles/common-places/{z}/{x}/{y}`, cached for a minute by the edge). Places are synced from the User Service.'
  })
  @ApiProduces('application/x-protobuf')
  @ApiOkResponse({ description: 'The tile' })
  @ApiNoContentResponse({ description: 'No common place in this tile' })
  @ApiErrors(422)
  async tile(@Param() params: TileParamsDto, @Res({ passthrough: true }) res: Response) {
    const tile = await this.commonPlaces.tile(params);
    if (!tile) {
      res.status(HttpStatus.NO_CONTENT);
      return undefined;
    }
    // StreamableFile sends the bytes as they are; a returned Buffer would be serialised as JSON.
    return new StreamableFile(tile, { type: 'application/x-protobuf', length: tile.length });
  }
}
