(() => {
  'use strict'
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(location.origin) ||
      new URLSearchParams(location.search).get('quick') !== '1') return
  const claims = new Map()
  const codeOf = value => {
    const code = String(value).trim()
    if (!/^\d{8}$/.test(code)) throw Error('Expected 8 digits')
    return code
  }
  const clean = ({type,sdp}) => ({type,sdp})
  async function post(op,data) {
    const response=await fetch('/pair/'+op,{method:'POST',mode:'same-origin',credentials:'omit',
      cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),
      signal:AbortSignal.timeout(7000)})
    if (!response.ok) throw Error('Pairing unavailable ('+response.status+')')
    return response.json()
  }
  async function poll(code,ticket) {
    const end = Date.now()+180000
    while (Date.now()<end) {
      await new Promise(done=>setTimeout(done,1000))
      const {desc}=await post('poll',{code,ticket})
      if (desc) return desc
    }
    throw Error('Pairing expired')
  }
  window.PassBridge=Object.freeze({
    async offer(desc) {
      const {code,ticket}=await post('offer',{desc:clean(desc)})
      const answer=poll(code,ticket)
      answer.catch(()=>{})
      return {code,answer}
    },
    async join(value) {
      const code=codeOf(value)
      const {desc,claim}=await post('join',{code})
      claims.set(code,claim)
      setTimeout(()=>{if(claims.get(code)===claim)claims.delete(code)},180000)
      return desc
    },
    async reply(value,desc) {
      const code=codeOf(value)
      const claim=claims.get(code)
      if (!claim) throw Error('No pending request')
      await post('reply',{code,claim,desc:clean(desc)})
      claims.delete(code)
    }
  })
})()
