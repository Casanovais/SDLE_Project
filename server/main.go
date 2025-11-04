// sdle.shoppinglist-main/server/main.go
package main

import (
	"crypto/rand"
	"encoding/hex"
	"log"
	"net/http"
	"sync"

	"github.com/gin-gonic/gin"
)

type Item struct {
	ID       int    `json:"id"`
	Name     string `json:"name"`
	Quantity int    `json:"quantity"`
	Checked  bool   `json:"checked"`
}

var lists = make(map[string]map[int]Item)
var listsMutex = &sync.RWMutex{}

func main() {
	router := gin.Default()
	log.Println("Servidor Go a arrancar...")

	api := router.Group("/api")
	{
		api.POST("/lists", createListHandler)
		api.GET("/lists/:listID", getListItemsHandler)
		api.POST("/lists/:listID/sync", syncListItemsHandler)
	}

	router.GET("/ping", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"message": "pong"})
	})

	router.Run(":8080")
}

func createListHandler(c *gin.Context) {
	b := make([]byte, 4)
	rand.Read(b)
	listID := "lista-" + hex.EncodeToString(b)

	listsMutex.Lock()
	lists[listID] = make(map[int]Item)
	listsMutex.Unlock()

	log.Printf("Nova lista criada: %s", listID)
	c.JSON(http.StatusOK, gin.H{"listID": listID})
}

func getListItemsHandler(c *gin.Context) {
	listID := c.Param("listID")

	listsMutex.RLock()
	itemsMap, exists := lists[listID]
	if !exists {
		// MUDANÇA: Não retorna 404.
		// Se a lista não existe (ex: servidor reiniciou),
		// apenas retorna uma lista vazia. O cliente (Dexie) é a fonte da verdade.
		listsMutex.RUnlock()
		c.JSON(http.StatusOK, []Item{}) // Retorna uma slice vazia
		return
	}

	items := make([]Item, 0, len(itemsMap))
	for _, item := range itemsMap {
		items = append(items, item)
	}
	listsMutex.RUnlock()

	c.JSON(http.StatusOK, items)
}

func syncListItemsHandler(c *gin.Context) {
	listID := c.Param("listID")

	var clientItems []Item
	if err := c.BindJSON(&clientItems); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "JSON inválido"})
		return
	}

	listsMutex.Lock()
	_, exists := lists[listID]
	if !exists {
		// MUDANÇA: Não retorna 404.
		// Se o servidor não conhece esta lista, cria-a.
		// Isto corrige o erro de "Sync" após reiniciar o servidor.
		log.Printf("Lista %s não encontrada, a criar...", listID)
		lists[listID] = make(map[int]Item)
	}

	log.Printf("Sincronizando %d itens para a lista %s", len(clientItems), listID)

	// Lógica "Client Wins" (o cliente substitui os itens)
	newListItems := make(map[int]Item)
	for _, item := range clientItems {
		// Importante: Só sincroniza itens que tenham um ID
		// (isto liga-se à nossa correção no Dexie)
		if item.ID != 0 {
			newListItems[item.ID] = item
		}
	}
	lists[listID] = newListItems
	listsMutex.Unlock()

	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}