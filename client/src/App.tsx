// client/src/App.tsx
import { useState, useEffect, useCallback, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { db, type Item } from "./db";
import { useLiveQuery } from "dexie-react-hooks";

// ... (HomePage não muda) ...
function HomePage() {
  const createNewList = async () => {
    try {
      const res = await fetch('/api/lists', { method: 'POST' });
      const data = await res.json();
      if (data.listID) {
        window.location.hash = data.listID;
      }
    } catch (error) {
      console.error("Falha ao criar lista:", error);
    }
  };

  return (
    <div className="flex flex-col items-center p-10">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">Bem-vindo!</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p>Crie uma nova lista de compras partilhável.</p>
          <Button onClick={createNewList}>Criar Nova Lista</Button>
          <hr/>
          <p className="text-sm text-gray-600">
            Ou, se já tem um link (ex: #lista-abc), cole-o no seu browser para
            abrir a lista.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}


// Componente da Lista
function ListPage({ listID }: { listID: string }) {
  const items = useLiveQuery(
    () => db.items
            .where('listID').equals(listID)
            .and(item => !item.deleted)
            .toArray(),
    [listID]
  );

  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState(1);

  // NOVO: Estado para guardar o item que está a ser editado
  const [editingItem, setEditingItem] = useState<Item | null>(null);

  // ... (Funções fetchFromServer, useEffect de fetch, useEffect de polling não mudam) ...
  const fetchFromServer = useCallback(async () => {
    if (!isOnline) return; // Do nothing when offline
    try {
      const res = await fetch(`/api/lists/${listID}`);
      if (!res.ok) throw new Error('Falha ao ligar ao servidor');

      const serverItems = await res.json() as Item[];
      
      for (const serverItem of serverItems) {
        if (!serverItem.id) continue;
        const localItem = await db.items.get(serverItem.id);
        
        if (!localItem || serverItem.lastModified > localItem.lastModified) {
          await db.items.put({ ...serverItem, listID });
        }
      }
      console.log(`Polling: Merge LWW de ${serverItems.length} itens da lista ${listID} completo.`);

    } catch (error) {
      console.error("Não foi possível carregar a lista:", error);
    }
  }, [listID, isOnline]);

  useEffect(() => {
    if (isOnline) fetchFromServer();
  }, [fetchFromServer, isOnline]);

  useEffect(() => {
    if (!isOnline) {
      // Se ficarmos offline, interrompe o polling
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
      console.log("Polling pausado (offline).");
      return;
    }

    console.log("Iniciando polling LWW a cada 3 segundos...");
    // start interval and keep id in ref so we can clear later
    pollingRef.current = window.setInterval(() => {
      fetchFromServer();
    }, 3000);

    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
    };
  }, [fetchFromServer, isOnline]);

  // addItem (não muda)
  const addItem = async () => {
    if (!name) return;
    try {
      const newItem: Item = {
        listID: listID,
        name,
        quantity,
        checked: false,
        lastModified: Date.now(),
        deleted: false,
      };
      await db.items.add(newItem);
      setName("");
      setQuantity(1);
    } catch (error) {
      console.error("Falha ao adicionar item: ", error);
    }
  };

  // removeItem (não muda)
  const removeItem = async (id: number) => {
    if (!id) return;
    await db.items.update(id, {
      deleted: true,
      lastModified: Date.now()
    });
  };

  // toggleChecked (não muda)
  const toggleChecked = async (id: number) => {
    if (!id) return;
    const item = await db.items.get(id);
    if (item) {
      await db.items.update(id, {
        checked: !item.checked,
        lastModified: Date.now()
      });
    }
  };

  // handleSync (não muda)
  const handleSync = async () => {
    try {
      const localItems = await db.items.where('listID').equals(listID).toArray();
      const res = await fetch(`/api/lists/${listID}/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(localItems),
      });
      if (!res.ok) throw new Error('Falha ao sincronizar');
      await fetchFromServer(); 
      alert('Sincronizado com a nuvem!');
    } catch (error) {
      console.error("Falha na sincronização:", error);
      alert('Falha ao sincronizar!');
    }
  };
  
  // NOVO: Função para guardar a edição
  const handleSaveEdit = async () => {
    if (!editingItem || !editingItem.id) return;

    // Atualiza a DB local com o novo nome/quantidade e o timestamp LWW
    await db.items.update(editingItem.id, {
      name: editingItem.name,
      quantity: editingItem.quantity,
      lastModified: Date.now() // A magia do LWW está aqui!
    });

    // Sai do modo de edição
    setEditingItem(null);
  };

  // NOVO: Função para atualizar o estado de edição
  const onEditChange = (field: 'name' | 'quantity', value: string | number) => {
    if (!editingItem) return;
    
    // Garante que a quantidade é um número
    if (field === 'quantity') {
      value = Number(value) || 1;
    }
    
    setEditingItem({
      ...editingItem,
      [field]: value
    });
  };

  return (
    <div className="min-h-screen p-6 bg-gray-50 flex flex-col items-center">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="flex justify-between items-center">
            <div>
              <CardTitle className="text-2xl">Shopping List</CardTitle>
              <p className="text-sm text-gray-500">
                ID: {listID} (partilhe o link!)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleSync}>
                Sync
              </Button>
              <Button
                variant={isOnline ? "destructive" : "secondary"}
                size="sm"
                onClick={() => setIsOnline((v) => !v)}
                title={isOnline ? "Switch to offline (pauses polling)" : "Switch to online (resumes polling)"}
              >
                {isOnline ? "Go Offline" : "Go Online"}
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2 mb-4">
            <Input
              placeholder="Item name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="flex-1"
            />
            <Input
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              className="w-20"
            />
            <Button onClick={addItem}>Add</Button>
          </div>

          <ul className="space-y-2">
            {items?.map((item) => (
              <li
                key={item.id} 
                className="flex justify-between items-center p-2 bg-white rounded shadow"
              >
                {/* MUDANÇA: Lógica para mostrar Input ou Texto */}
                {editingItem?.id === item.id ? (
                  /* ---- MODO DE EDIÇÃO ---- */
                  <div className="flex-1 flex items-center gap-2">
                    <Input
                      value={editingItem.name}
                      onChange={(e) => onEditChange('name', e.target.value)}
                      className="flex-1 h-8"
                    />
                    <Input
                      type="number"
                      min={1}
                      value={editingItem.quantity}
                      onChange={(e) => onEditChange('quantity', e.target.value)}
                      className="w-20 h-8"
                    />
                    <Button size="sm" onClick={handleSaveEdit}>Save</Button>
                  </div>
                ) : (
                  /* ---- MODO DE LEITURA ---- */
                  <>
                    <div className="flex items-center gap-2">
                      <Checkbox
                        checked={item.checked}
                        onCheckedChange={() => toggleChecked(item.id!)}
                      />
                      {/* NOVO: Adiciona 'onDoubleClick' para editar */}
                      <span
                        className={item.checked ? "line-through text-gray-400" : "cursor-pointer"}
                        onDoubleClick={() => setEditingItem({ ...item })}
                      >
                        {item.name} (x{item.quantity})
                      </span>
                    </div>
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => removeItem(item.id!)}
                    >
                      Delete
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

// ... (Componente App (roteador) não muda) ...
export default function App() {
  const [listID, setListID] = useState(window.location.hash.substring(1));

  useEffect(() => {
    const handleHashChange = () => {
      setListID(window.location.hash.substring(1));
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  return listID ? <ListPage listID={listID} /> : <HomePage />;
}
