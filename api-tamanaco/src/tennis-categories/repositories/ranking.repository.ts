import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Ranking } from '../entities/ranking.entity';

@Injectable()
export class RankingRepository {
  private readonly typeOrmRepository: Repository<Ranking>;

  constructor(
    @InjectRepository(Ranking)
    typeOrmRepository: Repository<Ranking>,
  ) {
    this.typeOrmRepository = typeOrmRepository;
  }

  async create(ranking: Ranking): Promise<Ranking> {
    const newRanking = this.typeOrmRepository.create(ranking);
    return await this.typeOrmRepository.save(newRanking);
  }

  async findById(rankingKey: number): Promise<Ranking | null> {
    const ranking = await this.typeOrmRepository.findOne({
      where: { rankingKey },
      relations: {
        tennisCategories: true,
      },
    });
    return ranking || null;
  }

  async findByNameInsensitive(name: string): Promise<Ranking | null> {
    return await this.typeOrmRepository
      .createQueryBuilder('ranking')
      .where('LOWER(TRIM(ranking.name)) = LOWER(:name)', { name: name.trim() })
      .getOne();
  }

  async findAll(): Promise<Ranking[]> {
    return await this.typeOrmRepository.find({
      order: { name: 'ASC' },
    });
  }

  async update(updateRanking: Ranking): Promise<Ranking> {
    return await this.typeOrmRepository.save(updateRanking);
  }

  async remove(rankingKey: number): Promise<boolean> {
    const ranking = await this.findById(rankingKey);
    if (!ranking) {
      return false;
    }
    await this.typeOrmRepository.remove(ranking);
    return true;
  }
}
