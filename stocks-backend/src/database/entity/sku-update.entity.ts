import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity('sku_updates')
export class SkuUpdate {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id: bigint;

  @Column({ type: 'bigint' })
  sku: bigint;

  @Column({ type: 'numeric' })
  amount: string;

  @CreateDateColumn()
  createdAt: Date;
}