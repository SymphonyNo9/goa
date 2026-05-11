import { render } from 'preact'
import { App } from './App'
import './index.css'

const root = document.getElementById('app')
if (root === null) {
  throw new Error('#app 节点未找到')
}
render(<App />, root)
