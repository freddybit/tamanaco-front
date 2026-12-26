import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateRankingDto } from '../dto/create-ranking.dto';
import { Ranking } from '../entities/ranking.entity';
import { RankingRepository } from '../repositories/ranking.repository';

@Injectable()
export class RankingService {
  constructor(private readonly rankingRepository: RankingRepository) {}

  async create(ranking: CreateRankingDto): Promise<Ranking> {
    if (!ranking) {
      throw new BadRequestException('El cuerpo de la petición no puede estar vacío.');
    }

    const name = ranking.name.trim();
    const existing = await this.rankingRepository.findByNameInsensitive(name);
    if (existing) {
      throw new ConflictException(`Ya existe un ranking con el nombre "${name}".`);
    }

    const newRanking = new Ranking({ name });
    return await this.rankingRepository.create(newRanking);
  }

  async findById(rankingKey: number): Promise<Ranking> {
    if (!rankingKey) {
      throw new BadRequestException('El identificador del ranking es obligatorio.');
    }
    const ranking = await this.rankingRepository.findById(rankingKey);
    if (!ranking) {
      throw new NotFoundException(`No se encontró un ranking con el ID ${rankingKey}.`);
    }
    return ranking;
  }

  async findAll(): Promise<Ranking[]> {
    return await this.rankingRepository.findAll();
  }

  async delete(rankingKey: number): Promise<boolean> {
    const removed = await this.rankingRepository.remove(rankingKey);
    if (!removed) {
      throw new NotFoundException(`No se encontró un ranking con el ID ${rankingKey}.`);
    }
    return removed;
  }
}
