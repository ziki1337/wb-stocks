import { WbCard } from './wb-card.dto';
import { WbCursor } from './wb-cursor.dto';

export interface WbResponse {
  cards: WbCard[];
  cursor: WbCursor;
}