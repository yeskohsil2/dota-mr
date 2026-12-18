import { unzipSync, strFromU8 } from 'fflate'
export const readPack = async (res: Response, id: string) => {
  const path = id === 'ton' || id === 'stars' ? 'animations/animation.json' : 'a/' + id + '.json'
  const files = unzipSync(new Uint8Array(await res.arrayBuffer()), {
    filter: f => f.name === path && f.originalSize < 1048576
  })
  return strFromU8(files[path])
}
