import { DeleteResult, Repository } from "typeorm";
import { Player } from "../entities/player.entity";
import { InjectRepository } from "@nestjs/typeorm";
import { BadGatewayException, Injectable, NotFoundException } from "@nestjs/common";

@Injectable()
export class PlayerRepository {

    private readonly typeOrmRepository: Repository<Player>;

    constructor(
        @InjectRepository(Player) 
        typeOrmRepository: Repository<Player>
    ) { 
        this.typeOrmRepository = typeOrmRepository;
    }

    async create(player:Player) {
        const newPlayer = this.typeOrmRepository.create(player);
        return await this.typeOrmRepository.save(newPlayer);
    }

    async findById(profileKey: number): Promise<Player | null> {
        const player = await this.typeOrmRepository.findOne({
            where: { profileKey },
            relations: {
                identityDocument: true,
                emails: true,
                phones: true,
                playerClubs: {
                    club: true,
                },
                verifications: true,
                playerDoubles: true,
                place: {
                    place: {
                        place: true,
                    },
                },
                stats: true,
                account: true,
                participations: true,
                playerTennisCategories: {
                    tennisCategory: {
                        ranking: true,
                    },
                },
                playerStatus: {
                    status: true,
                },
            },
        });

        if (!player) {
            throw new NotFoundException(`Player with profileKey ${profileKey} not found`);
        }
        return player;
    }

    async findAll(): Promise<Player[]> {
        return await this.typeOrmRepository.find();
    }

    async findAllWithRelations(): Promise<Player[]> {
        return await this.typeOrmRepository.find({
            relations: {
                identityDocument: true,
                emails: true,
                phones: true,
                playerClubs: {
                    club: true,
                },
                verifications: true,
                playerDoubles: true,
                place: true,
                stats: true,
                account: true,
                participations: true,
                playerTennisCategories: {
                    tennisCategory: true,
                },
                playerStatus: {
                    status: true,
                },
            },
        });
    }

    async update(updatePlayer: Player) {
        await this.typeOrmRepository.update(
            { profileKey: updatePlayer.profileKey },
            { 
                firstName: updatePlayer.firstName,
                firstLastname: updatePlayer.firstLastname,
                secondName: updatePlayer.secondName,
                secondLastname: updatePlayer.secondLastname,
                birthday: updatePlayer.birthday,
                sex: updatePlayer.sex,
                place_placeKey: updatePlayer.place_placeKey,
                photoOne: updatePlayer.photoOne,
                photoTwo: updatePlayer.photoTwo,
            }
        );
    }

    async deleteById(playerKey: number): Promise<DeleteResult> {
        return await this.typeOrmRepository.delete(
            { profileKey: playerKey },
        );
    }

    async findDirectoryPlayers(filters: {
        search?: string;
        sex?: string;
        clubKey?: number;
        categoryKey?: number;
    }): Promise<Player[]> {
        const qb = this.typeOrmRepository
            .createQueryBuilder('player')
            .leftJoinAndSelect('player.identityDocument', 'identityDocument')
            .leftJoinAndSelect('player.playerClubs', 'playerClub')
            .leftJoinAndSelect('playerClub.club', 'club')
            .leftJoinAndSelect('player.playerTennisCategories', 'ptc')
            .leftJoinAndSelect('ptc.tennisCategory', 'tennisCategory')
            .leftJoinAndSelect('tennisCategory.ranking', 'ranking')
            .leftJoinAndSelect('player.stats', 'stats')
            .where('player.isActive = true');

        if (filters.search?.trim()) {
            const like = `%${filters.search.trim().toLowerCase()}%`;
            qb.andWhere(
                `(LOWER(player.firstName) LIKE :like OR LOWER(COALESCE(player.secondName, '')) LIKE :like OR LOWER(player.firstLastname) LIKE :like OR LOWER(COALESCE(player.secondLastname, '')) LIKE :like OR LOWER(COALESCE(identityDocument.docNumber, '')) LIKE :like)`,
                { like },
            );
        }

        if (filters.sex?.trim()) {
            const normalized = filters.sex.trim().toLowerCase();
            if (normalized === 'm' || normalized === 'masculino') {
                qb.andWhere(`LOWER(player.sex) IN ('m', 'masculino')`);
            } else if (normalized === 'f' || normalized === 'femenino') {
                qb.andWhere(`LOWER(player.sex) IN ('f', 'femenino')`);
            }
        }

        if (filters.clubKey) {
            qb.andWhere(
                'EXISTS (SELECT 1 FROM playerclub pc_f WHERE pc_f.player_profilekey = player.profileKey AND pc_f.club_clubkey = :clubKey)',
                { clubKey: filters.clubKey },
            );
        }

        if (filters.categoryKey) {
            qb.andWhere(
                'EXISTS (SELECT 1 FROM playertenniscategory ptc_f WHERE ptc_f.player_profilekey = player.profileKey AND ptc_f.tenniscategory_catkey = :categoryKey)',
                { categoryKey: filters.categoryKey },
            );
        }

        return qb
            .orderBy('player.firstLastname', 'ASC')
            .addOrderBy('player.firstName', 'ASC')
            .getMany();
    }

    async findDirectoryPlayerById(profileKey: number): Promise<Player | null> {
        return this.typeOrmRepository
            .createQueryBuilder('player')
            .leftJoinAndSelect('player.identityDocument', 'identityDocument')
            .leftJoinAndSelect('player.playerClubs', 'playerClub')
            .leftJoinAndSelect('playerClub.club', 'club')
            .leftJoinAndSelect('player.playerTennisCategories', 'ptc')
            .leftJoinAndSelect('ptc.tennisCategory', 'tennisCategory')
            .leftJoinAndSelect('tennisCategory.ranking', 'ranking')
            .leftJoinAndSelect('player.stats', 'stats')
            .where('player.profileKey = :profileKey', { profileKey })
            .andWhere('player.isActive = true')
            .getOne();
    }

}