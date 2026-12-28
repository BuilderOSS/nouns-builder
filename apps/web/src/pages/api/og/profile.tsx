/* eslint-disable @next/next/no-img-element */

import { MyDaosResponse } from '@buildeross/sdk/subgraph'
import { getEnsAvatar, getEnsName } from '@buildeross/utils/ens'
import { bgForAddress } from '@buildeross/utils/gradient'
import { NextRequest } from 'next/server'
import {
  baseContainerStyle,
  createOGImageResponse,
  getFontsData,
  handleBadRequest,
  handleHead,
  handleOptions,
  OGFooter,
  OGHeader,
  parseRequestData,
} from 'src/utils/api/og'
import { loadOgImage } from 'src/utils/api/ogImage'
import { isAddress } from 'viem'

const walletSnippet = (_addr: string) =>
  _addr.substring(0, 5) + '...' + _addr.substring(_addr.length - 5, _addr.length)

export const config = {
  runtime: 'edge',
}

export default async function handler(req: NextRequest) {
  if (req.method === 'OPTIONS') {
    return handleOptions()
  }

  if (req.method === 'HEAD') {
    return handleHead()
  }

  const { searchParams } = new URL(req.url)
  const addressParam = searchParams.get('address')
  const rawData = searchParams.get('data')

  if (!rawData || !addressParam || !isAddress(addressParam, { strict: false })) {
    return handleBadRequest()
  }

  const address = addressParam.toLowerCase() as `0x${string}`

  const ens = (await getEnsName(address))?.toLowerCase()

  const displayName = ens === address ? walletSnippet(address) : ens

  const avatar = ens === address ? '' : await getEnsAvatar(ens)

  const { data, error } = parseRequestData<{ daos: MyDaosResponse }>(req)
  if (error) return error
  const daos = Array.isArray(data.daos) ? data.daos.slice(0, 6) : []

  const [fontsData, avatarImage, daoImages] = await Promise.all([
    getFontsData(),
    loadOgImage(avatar),
    Promise.all(daos.map((dao) => loadOgImage(dao.contractImage))),
  ])

  return createOGImageResponse(
    <div style={baseContainerStyle}>
      <OGHeader />
      <OGFooter />
      <div
        style={{
          display: 'flex',
          position: 'absolute',
          top: 50,
          right: 95,
          alignItems: 'center',
          gap: '16px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: bgForAddress(address, avatarImage),
            height: '36px',
            width: '36px',
            borderRadius: '9999px',
          }}
        >
          {avatarImage && (
            <img
              alt="avatar"
              src={avatarImage}
              style={{
                height: '36px',
                width: '36px',
                borderRadius: '9999px',
                objectFit: 'cover',
                objectPosition: 'center',
              }}
            />
          )}
        </div>
        <p style={{ fontSize: '32px', fontWeight: 700 }}>{displayName}</p>
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-start',
          gap: '24px',
        }}
      >
        <p style={{ fontSize: '32px', fontWeight: 700 }}>DAOs</p>
        <div
          style={{
            display: 'flex',
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: '24px',
          }}
        >
          {daos.map((dao, index) => {
            const daoImage = daoImages[index]
            return (
              <div
                key={dao.collectionAddress}
                style={{
                  display: 'flex',
                  flexDirection: 'row',
                  border: '2px solid #f2f2f2',
                  justifyItems: 'center',
                  padding: '20px',
                  paddingTop: '0px',
                  paddingBottom: '0px',
                  borderRadius: '12px',
                  gap: '16px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: bgForAddress(dao.collectionAddress ?? '', daoImage),
                    height: '48px',
                    width: '48px',
                    borderRadius: '9999px',
                    marginTop: '12px',
                  }}
                >
                  {daoImage && (
                    <img
                      alt="user image"
                      src={daoImage}
                      style={{
                        height: '48px',
                        width: '48px',
                        borderRadius: '9999px',
                        objectFit: 'cover',
                        objectPosition: 'center',
                      }}
                    />
                  )}
                </div>
                <p style={{ fontSize: '32px', fontWeight: 700 }}>{dao.name}</p>
              </div>
            )
          })}
        </div>
      </div>
    </div>,
    fontsData
  )
}
