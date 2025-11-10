// sdle.shoppinglist-main/server/main.go
package main

import (
	"crypto/rand"
	"database/sql" // Pacote SQL standard
	"encoding/hex"
	"log"
	"net/http"
	"os" // Para criar a pasta da DB
	// A LINHA 'import "sync"' FOI REMOVIDA DAQUI, causou me buedas problemas

	"github.com/gin-gonic/gin"
	_ "github.com/mattn/go-sqlite3" // O driver SQLite
)

// MUDANÇA: Item.ID é agora 'string' para o UUID
type Item struct {
	ID           string `json:"id"`
	ListID       string `json:"listID"`
	Name         string `json:"name"`
	Quantity     int    `json:"quantity"`
	Checked      bool   `json:"checked"`
	LastModified int64  `json:"lastModified"`
	Deleted      bool   `json:"deleted"`
}

var db *sql.DB
const dbPath = "/app/data/shoppinglist.db"

func main() {
	if err := os.MkdirAll("/app/data", 0755); err != nil {
		log.Fatalf("Falha ao criar diretório da base de dados: %v", err)
	}

	var err error
	db, err = sql.Open("sqlite3", dbPath)
	if err != nil {
		log.Fatalf("Falha ao abrir a base de dados: %v", err)
	}
	defer db.Close()

	if err := initDB(); err != nil {
		log.Fatalf("Falha ao inicializar a base de dados: %v", err)
	}

	router := gin.Default()
	log.Println("Servidor Go a arrancar com persistência SQLite...")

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

func initDB() error {
	createTableSQL := `
	CREATE TABLE IF NOT EXISTS items (
		listID TEXT NOT NULL,
		id TEXT NOT NULL,
		name TEXT,
		quantity INTEGER,
		checked BOOLEAN,
		lastModified INTEGER,
		deleted BOOLEAN,
		PRIMARY KEY (listID, id)
	);`
	_, err := db.Exec(createTableSQL)
	return err
}

func createListHandler(c *gin.Context) {
	b := make([]byte, 4)
	rand.Read(b)
	listID := "lista-" + hex.EncodeToString(b)
	log.Printf("Novo ID de lista gerado: %s", listID)
	c.JSON(http.StatusOK, gin.H{"listID": listID})
}

func getListItemsHandler(c *gin.Context) {
	listID := c.Param("listID")
	items := []Item{}

	rows, err := db.Query("SELECT id, listID, name, quantity, checked, lastModified, deleted FROM items WHERE listID = ?", listID)
	if err != nil {
		log.Printf("Erro ao ler da DB (getList): %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erro de servidor"})
		return
	}
	defer rows.Close()

	for rows.Next() {
		var item Item
		if err := rows.Scan(&item.ID, &item.ListID, &item.Name, &item.Quantity, &item.Checked, &item.LastModified, &item.Deleted); err != nil {
			log.Printf("Erro ao ler linha da DB: %v", err)
			continue
		}
		items = append(items, item)
	}

	c.JSON(http.StatusOK, items)
}

func syncListItemsHandler(c *gin.Context) {
	listID := c.Param("listID")

	var clientItems []Item
	if err := c.BindJSON(&clientItems); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "JSON inválido"})
		return
	}

	tx, err := db.Begin()
	if err != nil {
		log.Printf("Erro ao iniciar transação: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erro de servidor"})
		return
	}

	stmt, err := tx.Prepare(`
		INSERT INTO items (listID, id, name, quantity, checked, lastModified, deleted)
		VALUES (?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(listID, id) DO UPDATE SET
			name = excluded.name,
			quantity = excluded.quantity,
			checked = excluded.checked,
			lastModified = excluded.lastModified,
			deleted = excluded.deleted
		WHERE excluded.lastModified > items.lastModified;
	`)
	if err != nil {
		log.Printf("Erro ao preparar statement: %v", err)
		tx.Rollback()
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erro de servidor"})
		return
	}
	defer stmt.Close()

	log.Printf("Sincronizando (LWW Merge SQL) %d itens para a lista %s", len(clientItems), listID)

	for _, item := range clientItems {
		if item.ID == "" || item.ListID == "" {
			continue
		}
		_, err := stmt.Exec(item.ListID, item.ID, item.Name, item.Quantity, item.Checked, item.LastModified, item.Deleted)
		if err != nil {
			log.Printf("Erro ao executar statement no item %s: %v", item.ID, err)
		}
	}

	if err := tx.Commit(); err != nil {
		log.Printf("Erro ao 'commitar' transação: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Erro de servidor"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"status": "ok"})
}