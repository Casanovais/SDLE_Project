// client/src/db.ts
import Dexie, { type Table } from 'dexie';

export interface Item {
  id: string; // MUDANÇA: O ID é agora um string (UUID)
  listID: string;
  name: string;
  quantity: number;
  checked: boolean;
  lastModified: number;
  deleted: boolean;
}

export class ShoppingListDB extends Dexie {
  items!: Table<Item>;

  constructor() {
    super('shoppingListDB');
    // MUDANÇA: Versão 5 para aplicar o novo ID
    this.version(5).stores({
      // MUDANÇA: 'id' já não é auto-incrementado.
      // É apenas a chave primária (&).
      items: '&id, listID, lastModified, deleted'
    });
  }
}

export const db = new ShoppingListDB();