import { type Type } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type as ToType } from 'class-transformer';
import { IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** Extend it to add filters to a list route. */
export class PageQueryDto {
  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @ToType(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'The nextCursor of the previous page',
  })
  @IsOptional()
  @IsUUID()
  cursor?: string;
}

/**
 * Builds a page from rows read in id order, one more than the limit. Ids are
 * UUID v7, so id order is creation order:
 *
 *   const rows = await projects
 *     .where({ organizationId: user.organizationId })
 *     .orderBy((p) => p.id.asc())
 *     .cursor(cursorOf(query))
 *     .limit(query.limit + 1)
 *     .all();
 *   return toPage(rows, query.limit);
 */
export function toPage<T extends { id: string }>(
  rows: T[],
  limit: number,
): Page<T> {
  const items = rows.slice(0, limit);
  return {
    items,
    nextCursor: rows.length > limit ? items[items.length - 1].id : null,
  };
}

/** No cursor gives an empty object, which the ORM reads as the first page. */
export function cursorOf({ cursor }: PageQueryDto): { id?: string } {
  return cursor ? { id: cursor } : {};
}

/** The OpenAPI model of a page: `class ProjectPageDto extends PageDto(ProjectDto) {}` */
export function PageDto<T>(Item: Type<T>): Type<Page<T>> {
  class PageOfItems implements Page<T> {
    @ApiProperty({ type: [Item] })
    items: T[];

    @ApiProperty({ type: String, format: 'uuid', nullable: true })
    nextCursor: string | null;
  }
  return PageOfItems;
}
