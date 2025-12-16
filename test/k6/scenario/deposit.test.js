import http from 'k6/http'
import { sleep, group, check } from 'k6'
import { Trend } from 'k6/metrics'
import { SharedArray } from 'k6/data'
import { getBaseUrl } from '../helpers/getBaseUrl.js'
import { login } from '../helpers/login.js'
import faker from 'k6/x/faker'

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

const users = new SharedArray('users', function () {
  return JSON.parse(open('../data/users.data.json'));
})

const depositTrend = new Trend('deposit_duration')

export default function () {

    const user = users[(__VU - 1) % users.length]
    let token

    group('Login', function () {
        const res = login(user.username, user.password)
        
        check(res, { 'login status 200': (r) => r.status === 200 })
        token = res.json('token')
    })

    group('Deposit', function () {
        const url = `${getBaseUrl()}/transfer`
        const payload = JSON.stringify({
            from: user.username,
            to: 'banks',
            amount: faker.numbers.intRange(1, 100)
        })
        const params = {
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`
            }
        }
        const start = Date.now()

        const res = http.post(url, payload, params)

        const duration = Date.now() - start
        depositTrend.add(duration)
        check(res, { 'deposit status 201': (r) => r.status === 201 })
    })

    sleep(1)
}