// client/src/db.ts
import Dexie, { type Table } from 'dexie';

export interface Item {
  id?: number; // MUDANÇA: ID volta a ser opcional
  listID: string;
  name: string;
  quantity: number;
  checked: boolean;
}

export class ShoppingListDB extends Dexie {
  items!: Table<Item>;

  constructor() {
    super('shoppingListDB');
    // MUDANÇA: Aumenta a versão para aplicar o novo schema
    this.version(3).stores({
      // MUDANÇA: 'id' volta a ser auto-incrementado (++)
      // 'listID' é agora um índice (para podermos fazer .where('listID'))
      items: '++id, listID'
    });
  }
}

export const db = new ShoppingListDB();