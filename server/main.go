// sdle.shoppinglist-main/server/main.go
package main

import (
	"crypto/rand"
	"encoding/hex"
	"log"
	"net/http"
	"sync"
	// A linha "time" foi removida daqui

	"github.com/gin-gonic/gin"
)

type Item struct {
	ID       int    `json:"id"`
	ListID   string `json:"listID"`
	Name     string `json:"name"`
	Quantity int    `json:"quantity"`
	Checked  bool   `json:"checked"`
	// Campos LWW
	LastModified int64 `json:"lastModified"`
	Deleted      bool  `json:"deleted"`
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
		listsMutex.RUnlock()
		c.JSON(http.StatusOK, []Item{})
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
	serverList, exists := lists[listID]
	if !exists {
		log.Printf("Lista %s não encontrada, a criar...", listID)
		serverList = make(map[int]Item)
		lists[listID] = serverList
	}

	log.Printf("Sincronizando (LWW Merge) %d itens para a lista %s", len(clientItems), listID)

	for _, clientItem := range clientItems {
		if clientItem.ID == 0 {
			continue
		}

		serverItem, itemExists := serverList[clientItem.ID]

		if !itemExists {
			serverList[clientItem.ID] = clientItem
		} else {
			if clientItem.LastModified > serverItem.LastModified {
				serverList[clientItem.ID] = clientItem
			}
		}
	}
	listsMutex.Unlock()

	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}