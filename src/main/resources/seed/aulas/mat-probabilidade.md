## 1. Probabilidade: a ideia central

Probabilidade mede a chance de um evento:

> P(A) = casos favoráveis / casos possíveis

Isso vale quando todos os resultados são **igualmente prováveis**. P varia de 0 (impossível) a 1 (certo) e pode ser escrita em fração, decimal ou porcentagem.

## 2. Evento complementar

> P(não A) = 1 − P(A)

Muitas questões ficam fáceis assim: “probabilidade de tirar pelo menos um 6 em 4 lançamentos” = 1 − (5/6)^4.

## 3. União e interseção

- **União** (A ou B): P(A ∪ B) = P(A) + P(B) − P(A ∩ B).
- **Interseção** (A e B): P(A ∩ B) = P(A) · P(B | A).
- Se A e B são **independentes**: P(A ∩ B) = P(A) · P(B).

Exemplo: dois dados. P(soma 7) = 6/36 = 1/6.

## 4. Análise combinatória

- **Princípio multiplicativo**: se uma decisão tem m opções e outra tem n, o total é m · n.
- **Permutação** (ordem importa, todos os elementos): P(n) = n!.
- **Arranjo** (ordem importa, parte dos elementos): A(n, p) = n! / (n − p)!.
- **Combinação** (ordem não importa): C(n, p) = n! / [p!(n − p)!].

Como decidir: se trocar a ordem gera resultado diferente, é arranjo/permutação; se não, é combinação.

## 5. Probabilidade com combinatória

Exemplo: de 5 homens e 4 mulheres, sorteando 3 pessoas, qual a chance de serem 2 homens e 1 mulher?

- Total: C(9,3) = 84.
- Favoráveis: C(5,2) · C(4,1) = 10 · 4 = 40.
- P = 40/84 ≈ 47,6%.

## 6. Probabilidade condicional

P(B | A) = P(A ∩ B) / P(A). É a chance de B **dado que** A ocorreu — muito usada em tabelas de dupla entrada.

## 7. Pegadinhas

1. Somar probabilidades de eventos que não são mutuamente exclusivos.
2. Esquecer de retirar o elemento sorteado (sorteio sem reposição).
3. Confundir “pelo menos um” com “exatamente um”.
4. Usar combinação quando a ordem importa (senhas, pódios).
5. Dividir pelo total errado (espaço amostral).

## Resumo

- P = favoráveis / possíveis.
- Complementar resolve “pelo menos um”.
- Ordem importa? arranjo. Não importa? combinação.
- Sem reposição, o denominador diminui.
