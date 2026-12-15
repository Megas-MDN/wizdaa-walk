import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional } from 'class-validator';
import { NameField, TextField } from '../common/fields.js';
import { PageDto } from '../common/pagination.js';

export class CreateProjectDto {
  @NameField()
  name: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @TextField(0, 5000)
  description?: string | null;
}

export class ProjectDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ type: String, nullable: true })
  description: string | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class ProjectPageDto extends PageDto(ProjectDto) {}
