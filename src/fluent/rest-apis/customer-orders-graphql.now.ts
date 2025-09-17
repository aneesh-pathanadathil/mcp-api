import '@servicenow/sdk/global';
import { RestApi } from '@servicenow/sdk/core';
import { processGraphQLQuery } from '../../server/graphql-handler.js';

RestApi({
    $id: Now.ID['customer_orders_graphql_api'],
    name: 'Customer Orders GraphQL API',
    service_id: 'customer_orders_graphql',
    active: true,
    short_description: 'GraphQL API for querying customer orders, order line items, and order tasks',
    consumes: 'application/json',
    produces: 'application/json',
    routes: [
        {
            $id: Now.ID['graphql_query_route'],
            name: 'GraphQL Query',
            path: '/query',
            method: 'POST',
            script: processGraphQLQuery,
            active: true,
            short_description: 'Execute GraphQL queries for customer orders',
            authorization: true,
            authentication: true,
            request_example: `{
    "query": "{
        customerOrders(customerName: \\"Acme Corp\\", state: \\"in_progress\\") {
            number
            state
            order_date
            account {
                name
                state
            }
            lineItems {
                number
                short_description
                quantity
                state
            }
            tasks {
                number
                short_description
                state
                assigned_to {
                    name
                }
            }
        }
    }",
    "variables": {}
}`,
            version: 1
        }
    ],
    versions: [
        {
            $id: Now.ID['v1'],
            version: 1,
            active: true,
            is_default: true,
            short_description: 'Initial version of Customer Orders GraphQL API'
        }
    ]
});