import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity('stock_update_errors')
export class StockUpdateError {
  @PrimaryGeneratedColumn('increment', { type: 'bigint' })
  id: bigint;

  @Column({ type: 'text' })
  errorText: string;

  @Column({ type: 'int', nullable: true })
  code: number | null;

  @Column('text', { array: true, default: () => "'{}'" })
  barcodes: string[];

  @CreateDateColumn()
  createdAt: Date;
}
