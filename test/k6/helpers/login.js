import http from 'k6/http'
import { getBaseUrl } from './getBaseUrl.js'

export function login(username, password) {
    const url = `${getBaseUrl()}/login`
    const payload = JSON.stringify({
        username,
        password
    })
    const params = {
        headers: {
            'Content-Type': 'application/json'
        }
    }
    const res = http.post(url, payload, params)

    return res
}