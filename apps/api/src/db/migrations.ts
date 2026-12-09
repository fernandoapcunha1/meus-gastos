/**
 * Migrations do banco, em ordem. Nunca edite uma que ja rodou: adicione uma nova no fim.
 *
 * Valores monetarios em centavos (INTEGER) para evitar erro de arredondamento.
 * Convencao de sinal em transactions.amount_cents: negativo = dinheiro saindo
 * (gasto/debito), positivo = entrando (receita, estorno, pagamento de fatura no cartao).
 */
export const migrations: string[] = [
  /* 1 */ `
  CREATE TABLE items (
    id              TEXT PRIMARY KEY,
    connector       TEXT NOT NULL,
    status          TEXT NOT NULL,
    last_updated_at TEXT,
    synced_at       TEXT NOT NULL
  );

  CREATE TABLE accounts (
    id            TEXT PRIMARY KEY,
    item_id       TEXT NOT NULL REFERENCES items(id),
    kind          TEXT NOT NULL CHECK (kind IN ('BANK', 'CREDIT')),
    subtype       TEXT,
    name          TEXT NOT NULL,
    balance_cents INTEGER NOT NULL,
    currency      TEXT NOT NULL,
    synced_at     TEXT NOT NULL
  );

  CREATE TABLE transactions (
    id                    TEXT PRIMARY KEY,
    account_id            TEXT NOT NULL REFERENCES accounts(id),
    date                  TEXT NOT NULL,
    description           TEXT NOT NULL,
    amount_cents          INTEGER NOT NULL,
    currency              TEXT NOT NULL,
    original_amount_cents INTEGER,
    original_currency     TEXT,
    status                TEXT NOT NULL,
    type                  TEXT,
    category              TEXT,
    bill_id               TEXT,
    installment_number    INTEGER,
    total_installments    INTEGER,
    created_at            TEXT NOT NULL,
    synced_at             TEXT NOT NULL
  );
  CREATE INDEX transactions_account_date ON transactions (account_id, date);
  CREATE INDEX transactions_date ON transactions (date);

  -- Ultima sincronizacao bem-sucedida de cada conta (base da janela incremental).
  CREATE TABLE sync_state (
    account_id     TEXT PRIMARY KEY REFERENCES accounts(id),
    last_synced_at TEXT NOT NULL
  );
  `,

  /* 2: vales (Alelo) como contas BENEFIT com lancamentos manuais */ `
  CREATE TABLE accounts_new (
    id            TEXT PRIMARY KEY,
    item_id       TEXT REFERENCES items(id),
    kind          TEXT NOT NULL CHECK (kind IN ('BANK', 'CREDIT', 'BENEFIT')),
    subtype       TEXT,
    name          TEXT NOT NULL,
    balance_cents INTEGER NOT NULL,
    currency      TEXT NOT NULL,
    synced_at     TEXT NOT NULL,
    -- pluggy = sincronizada; manual = mantida pelo usuario (a sync nunca mexe).
    source        TEXT NOT NULL DEFAULT 'pluggy' CHECK (source IN ('pluggy', 'manual'))
  );
  INSERT INTO accounts_new (id, item_id, kind, subtype, name, balance_cents, currency, synced_at)
    SELECT id, item_id, kind, subtype, name, balance_cents, currency, synced_at FROM accounts;
  DROP TABLE accounts;
  ALTER TABLE accounts_new RENAME TO accounts;

  ALTER TABLE transactions ADD COLUMN
    source TEXT NOT NULL DEFAULT 'pluggy' CHECK (source IN ('pluggy', 'manual'));

  -- Os dois vales. O saldo de contas BENEFIT e calculado pelos lancamentos (balance_cents fica 0).
  INSERT INTO accounts (id, item_id, kind, subtype, name, balance_cents, currency, synced_at, source)
  VALUES
    ('vale-refeicao', NULL, 'BENEFIT', 'MEAL', 'Alelo Refeicao', 0, 'BRL', strftime('%Y-%m-%dT%H:%M:%fZ'), 'manual'),
    ('vale-alimentacao', NULL, 'BENEFIT', 'FOOD', 'Alelo Alimentacao', 0, 'BRL', strftime('%Y-%m-%dT%H:%M:%fZ'), 'manual');
  `,

  /* 3: investimentos (Pluggy) */ `
  CREATE TABLE investments (
    id                    TEXT PRIMARY KEY,
    item_id               TEXT NOT NULL REFERENCES items(id),
    name                  TEXT NOT NULL,
    type                  TEXT NOT NULL,
    subtype               TEXT,
    status                TEXT,
    -- Valor atual liquido; aplicado = valor investido originalmente.
    balance_cents         INTEGER NOT NULL,
    gross_cents           INTEGER,
    invested_cents        INTEGER,
    currency              TEXT NOT NULL,
    issuer                TEXT,
    rate                  REAL,
    rate_type             TEXT,
    due_date              TEXT,
    purchase_date         TEXT,
    synced_at             TEXT NOT NULL
  );
  CREATE INDEX investments_item ON investments (item_id);
  `,

  /* 4: instituicao de cada conexao e dados do cartao */ `
  ALTER TABLE items ADD COLUMN institution TEXT;
  ALTER TABLE accounts ADD COLUMN credit_limit_cents INTEGER;
  ALTER TABLE accounts ADD COLUMN available_limit_cents INTEGER;
  ALTER TABLE accounts ADD COLUMN due_date TEXT;
  ALTER TABLE accounts ADD COLUMN brand TEXT;
  `,

  /* 5: faturas do cartao e mes previsto da fatura de cada lancamento */ `
  ALTER TABLE transactions ADD COLUMN bill_month TEXT;

  CREATE TABLE bills (
    id                TEXT PRIMARY KEY,
    account_id        TEXT NOT NULL REFERENCES accounts(id),
    due_date          TEXT NOT NULL,
    closing_date      TEXT,
    total_cents       INTEGER NOT NULL,
    minimum_cents     INTEGER,
    synced_at         TEXT NOT NULL
  );
  CREATE INDEX bills_account_due ON bills (account_id, due_date);

  -- Forca a proxima sync a buscar todo o historico de novo, para preencher bill_month.
  DELETE FROM sync_state;
  `,

  /* 6: correcoes do usuario, regras de categoria, configuracoes e pares de transferencia */ `
  -- Grupo escolhido pelo usuario para esta transacao (sobrepoe regra e mapeamento automatico).
  ALTER TABLE transactions ADD COLUMN user_group TEXT;
  -- 1 = usuario marcou como interna; 0 = marcou como NAO interna; NULL = automatico.
  ALTER TABLE transactions ADD COLUMN user_internal INTEGER;
  -- 1 = detectada como transferencia entre contas proprias (saida numa, entrada na outra).
  ALTER TABLE transactions ADD COLUMN paired_internal INTEGER NOT NULL DEFAULT 0;

  -- "Sempre que a descricao (normalizada) for X, o grupo e Y."
  CREATE TABLE category_rules (
    pattern    TEXT PRIMARY KEY,
    group_key  TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  -- Meta inicial de economia mensal, em centavos (R$ 3.000). Editavel pelo app.
  INSERT INTO settings (key, value) VALUES ('savings_goal_cents', '300000');
  `,
];
