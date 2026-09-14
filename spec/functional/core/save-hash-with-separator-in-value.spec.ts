import { createClient } from 'redis'

import { RedisConnection, Repository, Schema } from '$lib/index'

import { removeKeys } from '../helpers/redis-helper'

describe("save and fetch a string[] on a Hash whose elements contain the separator character", () => {

  let redis: RedisConnection
  let repository: Repository
  let schema: Schema

  beforeAll(async () => {
    redis = createClient()
    await redis.connect()

    schema = new Schema('save-hash-separator', {
      metadata: { type: 'string[]' }
    }, {
      dataStructure: 'HASH'
    })
    repository = new Repository(schema, redis)
  })

  beforeEach(async () => await removeKeys(redis, 'save-hash-separator:1'))
  afterAll(async () => {
    await removeKeys(redis, 'save-hash-separator:1')
    await redis.quit()
  })

  it('round-trips an array element containing the default | separator', async () => {
    await repository.save('1', {
      metadata: ['{"meta":{"userId":"auth0|vVFy3-1234567"}}']
    })

    const retrieved = await repository.fetch('1')

    expect(retrieved.metadata).toEqual(['{"meta":{"userId":"auth0|vVFy3-1234567"}}'])
  })

  it('round-trips multiple array elements where some contain the separator', async () => {
    await repository.save('1', { metadata: ['a|b', 'plain', 'c|d|e'] })

    const retrieved = await repository.fetch('1')

    expect(retrieved.metadata).toEqual(['a|b', 'plain', 'c|d|e'])
  })

  it('round-trips an array element containing a literal backslash', async () => {
    await repository.save('1', { metadata: ['a\\b', 'c'] })

    const retrieved = await repository.fetch('1')

    expect(retrieved.metadata).toEqual(['a\\b', 'c'])
  })

  it('correctly reads data written directly (as if by a version before this fix), where an element contains a literal backslash not adjacent to the separator', async () => {
    // simulates pre-existing HASH data written by the old plain .join(), with
    // no escaping -- a save()+fetch() round-trip through only the new code
    // can't catch a backward-compatibility regression here, since it would
    // be self-consistent even if the escaping scheme corrupted legacy data
    await redis.hSet('save-hash-separator:1', { metadata: ['C:\\Users\\foo', 'bar'].join('|') })

    const retrieved = await repository.fetch('1')

    expect(retrieved.metadata).toEqual(['C:\\Users\\foo', 'bar'])
  })
})
