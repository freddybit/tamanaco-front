import { ConflictException, NotFoundException } from '@nestjs/common';
import { ClubService } from './club.service';
import { ClubRepository } from '../repositories/club.repository';
import { PlaceRepository } from '../repositories/place.repository';
import { Club } from '../entities/club.entity';
import { Place } from '../entities/place.entity';

describe('ClubService (SPEC-031)', () => {
  let service: ClubService;
  let clubRepo: jest.Mocked<ClubRepository>;
  let placeRepo: jest.Mocked<PlaceRepository>;

  beforeEach(() => {
    clubRepo = {
      create: jest.fn(),
      findById: jest.fn(),
      findByNameInsensitive: jest.fn(),
      findAll: jest.fn(),
      update: jest.fn(),
      deleteById: jest.fn(),
    } as unknown as jest.Mocked<ClubRepository>;

    placeRepo = {
      findById: jest.fn(),
    } as unknown as jest.Mocked<PlaceRepository>;

    service = new ClubService(clubRepo, placeRepo);
  });

  it('creates club when place exists and name is unique', async () => {
    placeRepo.findById.mockResolvedValueOnce({ placeKey: 5, name: 'Caracas' } as Place);
    clubRepo.findByNameInsensitive.mockResolvedValueOnce(null);
    clubRepo.create.mockImplementationOnce(async (c) => ({ ...c, clubKey: 12 } as Club));

    const result = await service.create({ clubName: '  Centro Ítalo  ', Place_placeKey: 5 });

    expect(result.clubKey).toBe(12);
    expect(result.clubName).toBe('Centro Ítalo');
    expect(clubRepo.create).toHaveBeenCalledTimes(1);
  });

  it('throws 404 NotFoundException when Place_placeKey does not exist', async () => {
    placeRepo.findById.mockResolvedValueOnce(null);

    await expect(
      service.create({ clubName: 'Club Fantasma', Place_placeKey: 999 }),
    ).rejects.toThrow(NotFoundException);
    expect(clubRepo.create).not.toHaveBeenCalled();
  });

  it('throws 409 ConflictException on case-insensitive duplicate name', async () => {
    placeRepo.findById.mockResolvedValueOnce({ placeKey: 5, name: 'Caracas' } as Place);
    clubRepo.findByNameInsensitive.mockResolvedValueOnce({
      clubKey: 1,
      clubName: 'Club Tamanaco',
    } as Club);

    await expect(
      service.create({ clubName: 'club tamanaco', Place_placeKey: 5 }),
    ).rejects.toThrow(ConflictException);
    expect(clubRepo.create).not.toHaveBeenCalled();
  });

  it('throws 404 NotFoundException when club does not exist in findById', async () => {
    clubRepo.findById.mockResolvedValueOnce(null);
    await expect(service.findById(99)).rejects.toThrow(NotFoundException);
  });
});
