# Customer Orders GraphQL API

This ServiceNow application provides a GraphQL API for querying customer orders, their line items, and related tasks based on customer name and order state.

## API Endpoint

**POST** `/api/x_snc_customer_o_1/v1/customer_orders_graphql/query`

## Authentication

This API requires authentication. Users must have appropriate roles to access the customer order data.

## Request Format

```json
{
    "query": "GraphQL query string",
    "variables": {}
}
```

## GraphQL Schema

### Query Type: customerOrders

Query customer orders with optional filtering by customer name and state.

**Parameters:**
- `customerName` (String, optional): Filter orders by customer account name (partial match)
- `state` (String, optional): Filter orders by order state

**Available Fields:**
- `sys_id`: Unique identifier for the order
- `number`: Order number
- `state`: Current state of the order
- `order_date`: Date when the order was created
- `short_description`: Brief description of the order
- `total_amount_v2`: Total order amount
- `account`: Customer account information
  - `sys_id`: Account unique identifier
  - `name`: Account name
  - `state`: Account state/province
  - `city`: Account city
  - `country`: Account country
- `lineItems`: Array of order line items
  - `sys_id`: Line item unique identifier
  - `number`: Line item number
  - `short_description`: Line item description
  - `quantity`: Ordered quantity
  - `state`: Line item state
  - `unit_price`: Price per unit
  - `total_one_time_price`: Total price for line item
- `tasks`: Array of related order tasks
  - `sys_id`: Task unique identifier
  - `number`: Task number
  - `short_description`: Task description
  - `state`: Task state
  - `priority`: Task priority
  - `assigned_to`: Assigned user information
    - `sys_id`: User unique identifier
    - `name`: User full name
    - `email`: User email address

## Example Queries

### 1. Get all orders for a customer

```graphql
{
  customerOrders(customerName: "Acme Corp") {
    number
    state
    order_date
    total_amount_v2
    account {
      name
      state
    }
  }
}
```

### 2. Get orders by state with line items

```graphql
{
  customerOrders(state: "in_progress") {
    number
    state
    order_date
    account {
      name
    }
    lineItems {
      number
      short_description
      quantity
      state
      unit_price
    }
  }
}
```

### 3. Get complete order information with tasks

```graphql
{
  customerOrders(customerName: "Acme Corp", state: "in_progress") {
    number
    state
    order_date
    short_description
    account {
      name
      state
      city
    }
    lineItems {
      number
      short_description
      quantity
      state
      total_one_time_price
    }
    tasks {
      number
      short_description
      state
      priority
      assigned_to {
        name
        email
      }
    }
  }
}
```

## Sample Request

```bash
curl -X POST "https://your-instance.service-now.com/api/x_snc_customer_o_1/v1/customer_orders_graphql/query" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "query": "{ customerOrders(customerName: \"Acme Corp\") { number state order_date account { name } } }",
    "variables": {}
  }'
```

## Response Format

```json
{
  "data": {
    "customerOrders": [
      {
        "number": "ORD0001001",
        "state": "in_progress",
        "order_date": "2024-01-15 10:30:00",
        "account": {
          "name": "Acme Corp"
        }
      }
    ]
  }
}
```

## Error Response

```json
{
  "errors": [
    {
      "message": "Error description"
    }
  ]
}
```

## Order States

Common order states include:
- `draft`: Order is being prepared
- `new`: New order submitted
- `acknowledged`: Order has been acknowledged
- `in_progress`: Order is being processed
- `completed`: Order has been completed
- `canceled`: Order has been canceled

## Database Tables

This API queries the following ServiceNow tables:
- `sn_ind_tmt_orm_order`: Customer orders
- `sn_ind_tmt_orm_order_line_item`: Order line items
- `sn_ind_tmt_orm_order_task`: Order tasks
- `customer_account`: Customer account information
- `sys_user`: User information for task assignments

## Performance Considerations

- The API uses efficient querying by first filtering accounts when customerName is provided
- Only requested fields are included in the response to minimize data transfer
- Consider adding pagination for large result sets in production use