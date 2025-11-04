// client/src/db.ts
import Dexie, { type Table } from 'dexie';

export interface Item {
  id?: number;
  listID: string;
  name: string;
  quantity: number;
  checked: boolean;
  lastModified: number; // NOVO: Timestamp LWW (vamos usar Date.now())
  deleted: boolean;     // NOVO: A "Tombstone" (lápide)
}

export class ShoppingListDB extends Dexie {
  items!: Table<Item>;

  constructor() {
    super('shoppingListDB');
    // MUDANÇA: Aumenta a versão para aplicar o novo schema
    this.version(4).stores({
      // MUDANÇA: Adiciona índices para 'lastModified' e 'deleted'
      items: '++id, listID, lastModified, deleted'
    });
  }
}

export const db = new ShoppingListDB();