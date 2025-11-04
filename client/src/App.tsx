// client/src/App.tsx
// Adiciona o 'useCallback'
import React, { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { db, type Item } from "./db";
import { useLiveQuery } from "dexie-react-hooks";

// ... (Componente HomePage não muda) ...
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
    () => db.items.where('listID').equals(listID).toArray(),
    [listID]
  );

  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState(1);

  // MUDANÇA: Envolvemos a lógica de 'fetch' num 'useCallback'
  // para que a possamos re-utilizar em segurança no 'setInterval'
  const fetchFromServer = useCallback(async () => {
    try {
      const res = await fetch(`/api/lists/${listID}`);
      if (!res.ok) throw new Error('Falha ao ligar ao servidor');

      const serverItems = await res.json() as Item[];
      const itemsWithListID = serverItems
        .filter(item => item.id)
        .map(item => ({ ...item, listID }));

      if (itemsWithListID.length > 0) {
        // bulkPut é "inteligente": adiciona novos, atualiza existentes
        await db.items.bulkPut(itemsWithListID); 
        console.log(`Polling: Carregados ${itemsWithListID.length} itens da lista ${listID}.`);
      }
    } catch (error) {
      console.error("Não foi possível carregar a lista:", error);
    }
  }, [listID]); // Esta função é recriada se o listID mudar

  // Efeito que corre apenas 1 vez quando a página carrega
  useEffect(() => {
    fetchFromServer();
  }, [fetchFromServer]); // Corre o fetch inicial

  // NOVO: Efeito para o Polling automático
  useEffect(() => {
    console.log("Iniciando polling a cada 3 segundos...");
    // A cada 3000ms (3 segundos), vai buscar os dados ao servidor
    const interval = setInterval(() => {
      fetchFromServer();
    }, 3000);

    // Limpa o intervalo quando o componente "morre"
    return () => clearInterval(interval);
  }, [fetchFromServer]); // Reinicia o intervalo se o fetchFromServer mudar

  // ... (o resto das funções addItem, removeItem, toggleChecked continuam iguais) ...
  const addItem = async () => {
    if (!name) return;
    try {
      const newItem: Item = {
        listID: listID,
        name,
        quantity,
        checked: false,
      };
      await db.items.add(newItem);
      setName("");
      setQuantity(1);
    } catch (error) {
      console.error("Falha ao adicionar item: ", error); 
    }
  };

  const removeItem = async (id: number) => {
    if (!id) return;
    await db.items.delete(id);
  };

  const toggleChecked = async (id: number) => {
    if (!id) return;
    const item = await db.items.get(id);
    if (item) {
      await db.items.update(id, { checked: !item.checked });
    }
  };

  // Função de Sync (sem alterações)
  const handleSync = async () => {
    try {
      const localItems = await db.items.where('listID').equals(listID).toArray();
      
      const res = await fetch(`/api/lists/${listID}/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(localItems),
      });

      if (!res.ok) throw new Error('Falha ao sincronizar');
      alert('Sincronizado com a nuvem!');
    } catch (error) {
      console.error("Falha na sincronização:", error);
      alert('Falha ao sincronizar!');
    }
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
            <Button variant="outline" size="sm" onClick={handleSync}>
              Sync
            </Button>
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
                <div className="flex items-center gap-2">
                  <Checkbox
                    checked={item.checked}
                    onCheckedChange={() => toggleChecked(item.id!)}
                  />
                  <span className={item.checked ? "line-through text-gray-400" : ""}>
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