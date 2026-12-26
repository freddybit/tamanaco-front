import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TennisCategory } from '../entities/tennis-category.entity';

@Injectable()
export class TennisCategoryRepository {
  private readonly typeOrmRepository: Repository<TennisCategory>;

  constructor(
    @InjectRepository(TennisCategory)
    typeOrmRepository: Repository<TennisCategory>,
  ) {
    this.typeOrmRepository = typeOrmRepository;
  }

  async create(tennisCategory: TennisCategory): Promise<TennisCategory> {
    const newTennisCategory = this.typeOrmRepository.create(tennisCategory);
    return await this.typeOrmRepository.save(newTennisCategory);
  }

  async findById(catKey: number): Promise<TennisCategory | null> {
    const tennisCategory = await this.typeOrmRepository.findOne({
      where: { catKey },
      relations: {
        ranking: true,
        tournaments: true,
        playerTennisCategories: true,
      },
    });
    return tennisCategory || null;
  }

  async findByNameAndRankingInsensitive(
    categoryName: string,
    rankingKey: number,
  ): Promise<TennisCategory | null> {
    return await this.typeOrmRepository
      .createQueryBuilder('cat')
      .where('cat.ranking_rankingKey = :rankingKey', { rankingKey })
      .andWhere('LOWER(TRIM(cat.categoryName)) = LOWER(:name)', {
        name: categoryName.trim(),
      })
      .getOne();
  }

  async findAll(rankingKey?: number): Promise<TennisCategory[]> {
    return await this.typeOrmRepository.find({
      where: rankingKey !== undefined ? { ranking_rankingKey: rankingKey } : {},
      relations: { ranking: true },
      order: { categoryName: 'ASC' },
    });
  }

  async update(updateTennisCategory: TennisCategory): Promise<TennisCategory> {
    return await this.typeOrmRepository.save(updateTennisCategory);
  }

  async remove(catKey: number): Promise<boolean> {
    const tennisCategory = await this.findById(catKey);
    if (!tennisCategory) {
      return false;
    }
    await this.typeOrmRepository.remove(tennisCategory);
    return true;
  }
}
