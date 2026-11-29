## 1. Identificar o padrão em 10 segundos

Olhe as diferenças e os quocientes:

- 5, 9, 13, 17 → soma constante 4 → **PA**, r = 4.
- 3, 6, 12, 24 → multiplicação constante 2 → **PG**, q = 2.
- 100, 90, 81 → multiplicação por 0,9 → **PG** decrescente.

Se o aumento é em **reais por período**, é PA. Se é em **porcentagem por período**, é PG.

## 2. Exercício 1 — PA

> Um poupador guarda R$ 120 no 1º mês e aumenta R$ 30 por mês.

a) a_n = 120 + (n − 1)·30.
b) No 10º mês: 120 + 9·30 = **R$ 390**.
c) Total em 10 meses: S = 10·(120 + 390)/2 = **R$ 2.550**.

Fórmula da soma: S_n = n·(a_1 + a_n)/2.

## 3. Exercício 2 — PG

> Uma bicicleta de R$ 3.000 se desvaloriza 10% ao ano.

a) a_n = 3000 · 0,9^(n−1).
b) Após 3 anos: 3000 · 0,9³ = **R$ 2.187**.
c) Após quantos anos vale menos de R$ 1.500? 0,9^n < 0,5 → n ≈ 7 anos (por logaritmo ou teste).

## 4. Exercício 3 — soma infinita

> Uma bola cai de 4 m; a cada quique sobe metade. Qual a distância total percorrida?

- Descida: 4 + 2 + 1 + 0,5 + … = 4/(1 − 0,5) = 8 m.
- Subida: 2 + 1 + 0,5 + … = 2/(1 − 0,5) = 4 m.
- Total: 8 + 4 = **12 m**.

Soma infinita: S = a_1/(1 − q), válida para |q| < 1.

## 5. Erros que custam pontos

1. Usar n em vez de (n − 1) no termo geral.
2. Aplicar juros simples em contexto de porcentagem composta.
3. Trocar a fórmula da soma da PA com a da PG.
4. Esquecer que a PG alterna sinal quando q < 0.
5. Confundir “após 4 quiques” com o 4º termo da sequência.

## 6. Cinco perguntas rápidas

1. PA com a_1 = 7 e r = 5. a_20? → 7 + 19·5 = 102.
2. PG com a_1 = 2 e q = 3. a_5? → 2·3⁴ = 162.
3. Soma dos 10 primeiros termos da PA 3, 7, 11…? → a_10 = 39; S = 10·42/2 = 210.
4. Um capital cresce 20% ao mês: é PA ou PG? → PG.
5. Soma infinita de 1 + 1/3 + 1/9 + …? → 1/(1 − 1/3) = 1,5.
