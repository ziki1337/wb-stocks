import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Index(['nmId', 'chrtId', 'sku'], { unique: true })
@Entity('all_skus')
export class AllSkus {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id: bigint;

  @Column({ type: 'bigint' })
  nmId: bigint;

  @Column({ type: 'bigint', name: 'chrt_id' })
  chrtId: bigint;

  @Column({ type: 'bigint' })
  sku: bigint;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
