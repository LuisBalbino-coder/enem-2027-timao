## 1. Decidir entre arranjo e combinação

Pergunte uma coisa só: **a ordem muda o resultado?**

- Se sim → arranjo ou permutação.
- Se não → combinação.
- Se é “escolher e depois organizar” → multiplique.

| Situação | Ferramenta |
|---|---|
| Escolher 3 alunos para uma comissão | C(n,3) |
| Escolher presidente, vice e secretário | A(n,3) |
| Organizar 5 livros na estante | 5! |
| Senha de 4 dígitos | 10⁴ |
| Filas com repetição | permutação com repetição |

## 2. Exercício 1 — combinação

> De 8 jogadores, quantos times de 5 podem ser formados?

C(8,5) = C(8,3) = (8·7·6)/(3·2·1) = **56**.

## 3. Exercício 2 — probabilidade com contagem

> Urna com 4 bolas brancas, 3 pretas e 5 verdes. Retiram-se 2 sem reposição. Qual a probabilidade de ambas serem verdes?

- Total: C(12,2) = 66.
- Favoráveis: C(5,2) = 10.
- P = 10/66 = **5/33 ≈ 15,2%**.

## 4. Exercício 3 — “pelo menos um”

> Um dado é lançado 3 vezes. Qual a probabilidade de sair pelo menos um 6?

Use o complementar: P(nenhum 6) = (5/6)³ = 125/216.
P(pelo menos um) = 1 − 125/216 = **91/216 ≈ 42,1%**.

Regra de ouro: “pelo menos um” quase sempre se resolve por **1 − P(nenhum)**.

## 5. Exercício 4 — probabilidade condicional

> 60% dos alunos estudam de manhã; entre esses, 30% fazem cursinho. Qual a probabilidade de um aluno aleatório estudar de manhã **e** fazer cursinho?

P = 0,6 · 0,3 = **0,18 = 18%**.

Se a pergunta fosse “dado que estuda de manhã, qual a chance de fazer cursinho?”, a resposta seria 30% — o “dado que” restringe o espaço amostral.

## 6. Cinco perguntas rápidas

1. C(10,2) = ? → 45.
2. A(5,2) = ? → 20.
3. Probabilidade de tirar 2 caras em 2 moedas? → 1/4.
4. Probabilidade de soma 7 em dois dados? → 6/36 = 1/6.
5. De quantas formas 3 pessoas se sentam em 3 cadeiras? → 3! = 6.
