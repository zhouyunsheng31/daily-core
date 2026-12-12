// One adapter serves any number of existing Web applications.
export default {
  id: 'example.web', requires: ['runtime'],
  start({ services, onStop }) {
    onStop(services.runtime.register('web', app => {
      const url = new URL(app.url)
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Expected a Web URL')
      return { kind: 'link', href: url.href }
    }))
  }
}
