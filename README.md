# API de Transferências

Esta API permite login, registro de usuários, consulta de usuários e transferência de valores, com regras básicas para aprendizado de testes e automação de APIs.

## Instalação

1. Clone o repositório ou copie os arquivos para seu ambiente.
2. Instale as dependências:
   ```
   npm install express swagger-ui-express
   ```

## Como executar

### Rest
- Para iniciar o servidor Rest:
  ```
  npm run startRest
  ```
- A API Rest estará disponível em `http://localhost:3000`.
- A documentação Swagger estará disponível em `http://localhost:3000/api-docs`.

### GraphQL
- Para iniciar o servidor GraphQL:
  ```
  npm run startGraphQL
  ```
- A API GraphQL estará disponível em `http://localhost:4000/graphql`
- GraphiQL habilitado no mesmo endereço.

## Endpoints

### Rest

#### Registro de usuário
- `POST /register`
  - Body: `{ "username": "string", "password": "string", "favorecido": true|false }`
  - Não permite usuários duplicados.

#### Login
- `POST /login`
  - Body: `{ "username": "string", "password": "string" }`
  - Login e senha obrigatórios.

#### Consulta de usuários
- `GET /users`
  - Retorna todos os usuários cadastrados.

#### Transferência de valores
- `POST /transfer`
  - Body: `{ "from": "string", "to": "string", "amount": number }`
  - Só permite transferências acima de R$ 5.000,00 para usuários favorecidos.

#### Consulta de transferências
- `GET /transfers`
  - Retorna todas as transferências realizadas.

### GraphQL

#### Registro de usuário
- `Mutation register`
  - Args: `( username: string, password: string, favorecido: boolean )`
  - Não permite usuários duplicados.

#### Login
- `Mutation login`
  - Args: `( username: string, password: string )`
  - Login e senha obrigatórios.

#### Consulta de usuários
- `Query users`
  - Retorna todos os usuários cadastrados.

#### Transferência de valores
- `Mutation transfer`
  - Body: `( from: string, to: string, amount: number )`
  - Só permite transferências acima de R$ 5.000,00 para usuários favorecidos.

#### Consulta de transferências
- `Query transfers`
  - Retorna todas as transferências realizadas.

## Observações
- O banco de dados é em memória, os dados são perdidos ao reiniciar o servidor.

## Testes de Desempenho

A ferramenta k6 foi utilizada para praticar testes de performance. A API Rest foi utilizada para os cenários. Os conceitos utilizados são descritos neste tópico.

### Thresholds e Stages

O código abaixo, armazenado em `test/k6/scenario/deposit.test.js`, demonstra o uso de thresholds e stages.
O Threshold definido em `http_req_duration` verifica o critério de aceite em que 95% das requisições devem ser concluídas em menos de 2 segundos.
Os stages definem o fluxo de usuários: começa com 0 usuários, incrementa até 10 usuários ao longo de 3 segundos (Ramp up), mantém 10 usuários por 15 segundos (Average), simula um pico de 100 usuários num curto período de 2 segundos (Spike), volta a 10 usuários em 5 segundos (Ramp down), e encerra todos os usuários em mais 5 segundos (Ramp down).

```
export const options = {
    thresholds: {
        http_req_duration: ['p(95)<2000'], // 95% das requests devem ser < 2s
    },
    stages: [
        { duration: '3s', target: 10 }, // Ramp up
        { duration: '15s', target: 10 }, // Average
        { duration: '2s', target: 100 }, // Spike
        { duration: '5s', target: 10 }, // Ramp down
        { duration: '5s', target: 0 }, // Ramp down
    ]
}
```

### Helpers e Variável de Ambiente

O código abaixo, armazenado em `test/k6/scenario/deposit.test.js`, demonstra o uso de um helper para buscar a URL da API em teste.
```
import { getBaseUrl } from '../helpers/getBaseUrl.js'
...
        const url = `${getBaseUrl()}/transfer`
```
A implementacao do método getBaseUrl() está no arquivo `test/k6/helpers/getBaseUrl.js`.
```
export function getBaseUrl() {
    return __ENV.BASE_URL || 'http://localhost:3000'
}
```
Essa função consulta a variável de ambiente `BASE_URL`. Se não for definida, utiliza a URL padrão `http://localhost:3000`.

### Group e Check

O código abaixo, armazenado em `test/k6/scenario/deposit.test.js`, demonstra a organização do cenário com uso de groups e checks individuais para cada requisição. O grupo "Login" agrupa a requisição de login (com helper específico para login) e a verificação de status "OK", enquanto o grupo "Deposit" agrupa a requisição de transferência (sem helper específico) e a verificação de status "CREATED". 
```
    group('Login', function () {
        const res = login(user.username, user.password)
        
        check(res, { 'login status 200': (r) => r.status === 200 })
        ...
    })

    group('Deposit', function () {
        const url = `${getBaseUrl()}/transfer`
        ...
        const res = http.post(url, payload, params)
        ...
        check(res, { 'deposit status 201': (r) => r.status === 201 })
    })
```

### Trend

Além do check, o grupo "Deposit" em `test/k6/scenario/deposit.test.js` também possui um trend `deposit_duration` para coletar métricas, exibidas no relatório.
```
const depositTrend = new Trend('deposit_duration')
...
    group('Deposit', function () {
        ...
        const start = Date.now()

        const res = http.post(url, payload, params)

        const duration = Date.now() - start
        depositTrend.add(duration)
        ...
    })
```

### Faker

O Faker foi utilizado para gerar um valor aleatório a ser depositado na requisição de transferência em `test/k6/scenario/deposit.test.js`.
```
    group('Deposit', function () {
        const url = `${getBaseUrl()}/transfer`
        const payload = JSON.stringify({
            from: user.username,
            to: 'banks',
            amount: faker.numbers.intRange(1, 100)
        })
        ...
        const res = http.post(url, payload, params)
        ...
    }
```

### Data-Driven Testing

Para fins didáticos, foram adicionados 10 usuários pré-cadastrados em `src/model/userModel.js`. O login e senha desses usuários de teste foram adicionados num arquivo de dados `test/k6/data/users.data.json`. Ao longo dos estágios descritos em `test/k6/scenario/deposit.test.js`, esses 10 usuários são carregados e selecionados individualmente de acordo com o índice/identificação de usuário simulado, armazenado na variável `__VU`, numerado de 1 a 10. Para o estágio de pico, onde são necessários 100 usuários, esses 10 usuários são reaproveitados de forma cíclica.
```
const users = new SharedArray('users', function () {
  return JSON.parse(open('../data/users.data.json'));
})
...
    const user = users[(__VU - 1) % users.length]
    ...
    group('Login', function () {
        const res = login(user.username, user.password)
        ...
    })
```

### Reaproveitamento de Resposta e Uso de Token de Autenticação

O cenário descrito em `test/k6/scenario/deposit.test.js` é realizado em duas etapas: login e transferência. Na requisição de login, o `token` de autenticação é recebido no corpo da resposta. Esse token é extraído e compartilhado para a requisição seguinte, que necessita do token de autenticação no header para autorizar a transferência.

```
    let token

    group('Login', function () {
        const res = login(user.username, user.password)
        ...
        token = res.json('token')
    })

    group('Deposit', function () {
        ...
        const params = {
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`
            }
        }
        ...
        const res = http.post(url, payload, params)
        ...
    })
```

### Relatório HTML

Um relatório de exemplo foi gerado, disponível em `test/k6/report/html-report.html`. Esse relatório possui a métrica personalizada `deposit_duration`, conforme descrito no tópico Trend.
