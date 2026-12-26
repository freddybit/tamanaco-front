import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ClubRepository } from '../repositories/club.repository';
import { PlaceRepository } from '../repositories/place.repository';
import { CreateClubDto } from '../dto/create-club.dto';
import { Club } from '../entities/club.entity';

@Injectable()
export class ClubService {
  constructor(
    private readonly clubRepository: ClubRepository,
    private readonly placeRepository: PlaceRepository,
  ) {}

  async create(club: CreateClubDto): Promise<Club> {
    if (!club) {
      throw new BadRequestException('El cuerpo de la petición no puede estar vacío.');
    }

    const clubName = club.clubName.trim();
    const place = await this.placeRepository.findById(club.Place_placeKey);
    if (!place) {
      throw new NotFoundException(
        `No se encontró la ubicación con ID ${club.Place_placeKey}.`,
      );
    }

    const existing = await this.clubRepository.findByNameInsensitive(clubName);
    if (existing) {
      throw new ConflictException(`Ya existe un club registrado con el nombre "${clubName}".`);
    }

    const newClub = new Club({
      clubName,
      Place_placeKey: club.Place_placeKey,
    });
    return await this.clubRepository.create(newClub);
  }

  async findById(clubKey: number): Promise<Club> {
    if (!clubKey) {
      throw new BadRequestException('El identificador del club es obligatorio.');
    }

    const club = await this.clubRepository.findById(clubKey);
    if (!club) {
      throw new NotFoundException(`No se encontró un club con el ID ${clubKey}.`);
    }

    return club;
  }

  async findAll(): Promise<Club[]> {
    return await this.clubRepository.findAll();
  }

  async deleteById(clubKey: number): Promise<{ deleted: boolean; clubKey: number }> {
    const existing = await this.clubRepository.findById(clubKey);
    if (!existing) {
      throw new NotFoundException(`No se encontró un club con el ID ${clubKey}.`);
    }
    await this.clubRepository.deleteById(clubKey);
    return { deleted: true, clubKey };
  }
}
