import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity('not_found_skus')
export class NotFoundSku {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id: bigint;

  @Column({ type: 'bigint' })
  sku: bigint;

  @CreateDateColumn()
  createdAt: Date;
}