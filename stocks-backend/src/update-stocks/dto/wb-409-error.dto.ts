import { WbErrorItem } from "./wb-error-item.dto";

export interface Wb409Error {
  data: WbErrorItem[];
  code: string;
  message: string;
}