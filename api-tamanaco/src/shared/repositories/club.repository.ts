import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Club } from '../entities/club.entity';

@Injectable()
export class ClubRepository {
  private readonly typeOrmRepository: Repository<Club>;

  constructor(
    @InjectRepository(Club)
    typeOrmRepository: Repository<Club>,
  ) {
    this.typeOrmRepository = typeOrmRepository;
  }

  async create(club: Club): Promise<Club> {
    const newClub = this.typeOrmRepository.create(club);
    return await this.typeOrmRepository.save(newClub);
  }

  async findById(clubKey: number): Promise<Club | null> {
    return await this.typeOrmRepository.findOne({
      where: { clubKey },
      relations: {
        playerClubs: true,
        place: true,
      },
    });
  }

  async findByNameInsensitive(clubName: string): Promise<Club | null> {
    return await this.typeOrmRepository
      .createQueryBuilder('club')
      .where('LOWER(TRIM(club.clubName)) = LOWER(:name)', { name: clubName.trim() })
      .getOne();
  }

  async findAll(): Promise<Club[]> {
    return await this.typeOrmRepository.find({
      relations: { place: true },
      order: { clubName: 'ASC' },
    });
  }

  async update(updateClub: Club): Promise<void> {
    await this.typeOrmRepository.update(
      { clubKey: updateClub.clubKey },
      {
        clubName: updateClub.clubName,
        Place_placeKey: updateClub.Place_placeKey,
      },
    );
  }

  async deleteById(clubKey: number): Promise<void> {
    await this.typeOrmRepository.delete({ clubKey });
  }
}
