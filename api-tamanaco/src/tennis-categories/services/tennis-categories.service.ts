import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateTennisCategoryDto } from '../dto/create-tennis-category.dto';
import { UpdateTennisCategoryDto } from '../dto/update-tennis-category.dto';
import { RankingRepository } from '../repositories/ranking.repository';
import { TennisCategoryRepository } from '../repositories/tennis-category.repository';
import { TennisCategory } from '../entities/tennis-category.entity';

@Injectable()
export class TennisCategoriesService {
  constructor(
    private readonly tennisCategoriesRepository: TennisCategoryRepository,
    private readonly rankingRepository: RankingRepository,
  ) {}

  async create(createTennisCategoryDto: CreateTennisCategoryDto): Promise<TennisCategory> {
    if (!createTennisCategoryDto) {
      throw new BadRequestException('El cuerpo de la petición no puede estar vacío.');
    }

    const ranking = await this.rankingRepository.findById(
      createTennisCategoryDto.ranking_rankingKey,
    );
    if (!ranking) {
      throw new NotFoundException(
        `No se encontró el ranking con ID ${createTennisCategoryDto.ranking_rankingKey}.`,
      );
    }

    const categoryName = createTennisCategoryDto.categoryName.trim();
    const existing = await this.tennisCategoriesRepository.findByNameAndRankingInsensitive(
      categoryName,
      createTennisCategoryDto.ranking_rankingKey,
    );
    if (existing) {
      throw new ConflictException(
        `Ya existe la categoría "${categoryName}" en el ranking "${ranking.name}".`,
      );
    }

    const newTennisCategory = new TennisCategory({
      categoryName,
      description: createTennisCategoryDto.description?.trim() || null,
      type: createTennisCategoryDto.type?.trim() || null,
      ranking_rankingKey: createTennisCategoryDto.ranking_rankingKey,
    });

    return await this.tennisCategoriesRepository.create(newTennisCategory);
  }

  async findAll(rankingKey?: number): Promise<TennisCategory[]> {
    if (rankingKey !== undefined && (!Number.isInteger(rankingKey) || rankingKey < 1)) {
      throw new BadRequestException('El parámetro rankingKey debe ser un entero positivo.');
    }
    return await this.tennisCategoriesRepository.findAll(rankingKey);
  }

  async findOne(catKey: number): Promise<TennisCategory> {
    const tennisCategory = await this.tennisCategoriesRepository.findById(catKey);
    if (!tennisCategory) {
      throw new NotFoundException(`No se encontró una categoría con el ID ${catKey}.`);
    }
    return tennisCategory;
  }

  async update(
    catKey: number,
    updateTennisCategoryDto: UpdateTennisCategoryDto,
  ): Promise<TennisCategory> {
    const tennisCategory = await this.tennisCategoriesRepository.findById(catKey);
    if (!tennisCategory) {
      throw new NotFoundException(`No se encontró una categoría con el ID ${catKey}.`);
    }

    if (updateTennisCategoryDto.categoryName === null) {
      throw new BadRequestException('El nombre de la categoría no puede ser nulo.');
    }
    if (updateTennisCategoryDto.ranking_rankingKey === null) {
      throw new BadRequestException('El ranking de la categoría no puede ser nulo.');
    }

    const targetRankingKey =
      updateTennisCategoryDto.ranking_rankingKey ?? tennisCategory.ranking_rankingKey;
    if (updateTennisCategoryDto.ranking_rankingKey !== undefined) {
      const ranking = await this.rankingRepository.findById(targetRankingKey);
      if (!ranking) {
        throw new NotFoundException(`No se encontró el ranking con ID ${targetRankingKey}.`);
      }
      tennisCategory.ranking = ranking;
    }

    const targetName =
      updateTennisCategoryDto.categoryName !== undefined
        ? updateTennisCategoryDto.categoryName.trim()
        : tennisCategory.categoryName;

    if (
      updateTennisCategoryDto.categoryName !== undefined ||
      updateTennisCategoryDto.ranking_rankingKey !== undefined
    ) {
      const duplicate = await this.tennisCategoriesRepository.findByNameAndRankingInsensitive(
        targetName,
        targetRankingKey,
      );
      if (duplicate && duplicate.catKey !== catKey) {
        throw new ConflictException(
          `Ya existe la categoría "${targetName}" en el ranking seleccionado.`,
        );
      }
    }

    tennisCategory.categoryName = targetName;
    tennisCategory.ranking_rankingKey = targetRankingKey;
    if (updateTennisCategoryDto.description !== undefined) {
      tennisCategory.description = updateTennisCategoryDto.description?.trim() || null;
    }
    if (updateTennisCategoryDto.type !== undefined) {
      tennisCategory.type = updateTennisCategoryDto.type?.trim() || null;
    }

    return await this.tennisCategoriesRepository.update(tennisCategory);
  }

  async remove(catKey: number): Promise<{ message: string }> {
    const tennisCategory = await this.tennisCategoriesRepository.findById(catKey);
    if (!tennisCategory) {
      throw new NotFoundException(`No se encontró una categoría con el ID ${catKey}.`);
    }
    await this.tennisCategoriesRepository.remove(catKey);
    return { message: `Categoría con ID ${catKey} eliminada correctamente.` };
  }
}
