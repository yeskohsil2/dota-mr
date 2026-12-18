import { unzipSync, strFromU8 } from 'fflate'
export const readDuck = async (res: Response) => {
  const files = unzipSync(new Uint8Array(await res.arrayBuffer()), {
    filter: f => f.name === 'a/utya.json' && f.originalSize < 1048576
  })
  return strFromU8(files['a/utya.json'])
}
