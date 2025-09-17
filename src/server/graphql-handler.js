import { gs } from '@servicenow/glide';
import { GlideRecord } from '@servicenow/glide';
import { RESTAPIRequest, RESTAPIResponse } from '@servicenow/glide/sn_ws_int';

export function processGraphQLQuery(request, response) {
    try {
        // Parse request body properly for ServiceNow REST API
        let requestBody;
        try {
            // Get the request body as string and parse it
            const bodyData = request.body && request.body.data ? request.body.data : request.body;
            if (typeof bodyData === 'string') {
                requestBody = JSON.parse(bodyData);
            } else {
                requestBody = bodyData;
            }
        } catch (parseError) {
            throw new Error('Invalid JSON in request body');
        }

        if (!requestBody || !requestBody.query) {
            throw new Error('Missing query in request body');
        }

        const query = requestBody.query;
        const variables = requestBody.variables || {};

        // Parse the GraphQL query (simple parser for this example)
        const result = parseAndExecuteQuery(query, variables);

        response.setStatus(200);
        response.setHeader('Content-Type', 'application/json');
        response.getStreamWriter().writeString(JSON.stringify({ data: result }));

    } catch (error) {
        const errorMessage = error.toString() || 'An unknown error occurred';
        gs.error('GraphQL API Error: ' + errorMessage);
        response.setStatus(500);
        response.setHeader('Content-Type', 'application/json');
        response.getStreamWriter().writeString(JSON.stringify({
            errors: [{
                message: errorMessage
            }]
        }));
    }
}

function parseAndExecuteQuery(query, variables) {
    // Simple GraphQL parser - looks for customerOrders query
    if (query.includes('customerOrders')) {
        return executeCustomerOrdersQuery(query, variables);
    }
    
    throw new Error('Unsupported query type');
}

function executeCustomerOrdersQuery(query, variables) {
    try {
        // Extract parameters from query or variables
        const customerNameMatch = query.match(/customerName:\s*['""]([^'""]+)['"]/);
        const stateMatch = query.match(/state:\s*['""]([^'""]+)['"]/);
        
        const customerName = customerNameMatch ? customerNameMatch[1] : (variables.customerName || '');
        const state = stateMatch ? stateMatch[1] : (variables.state || '');

        // Query orders
        const orders = queryOrders(customerName, state);
        
        // Check which fields are requested in the query
        const includeLineItems = query.includes('lineItems');
        const includeTasks = query.includes('tasks');
        const includeAccount = query.includes('account');

        // Enhance orders with requested related data
        const result = orders.map(order => {
            const orderResult = {
                sys_id: order.sys_id,
                number: order.number,
                state: order.state,
                order_date: order.order_date,
                short_description: order.short_description,
                total_amount_v2: order.total_amount_v2
            };

            if (includeAccount) {
                orderResult.account = queryAccount(order.account);
            }

            if (includeLineItems) {
                orderResult.lineItems = queryOrderLineItems(order.sys_id);
            }

            if (includeTasks) {
                orderResult.tasks = queryOrderTasks(order.sys_id);
            }

            return orderResult;
        });

        return { customerOrders: result };
    } catch (error) {
        throw new Error('Failed to execute customerOrders query: ' + error.toString());
    }
}

function queryOrders(customerName, state) {
    try {
        const orders = [];
        const gr = new GlideRecord('sn_ind_tmt_orm_order');
        
        // Add customer name filter if provided
        if (customerName) {
            // Use a separate query for account name filtering
            const accountGr = new GlideRecord('customer_account');
            accountGr.addQuery('name', 'CONTAINS', customerName);
            accountGr.query();
            
            const accountSysIds = [];
            while (accountGr.next()) {
                accountSysIds.push(accountGr.getUniqueValue());
            }
            
            if (accountSysIds.length > 0) {
                gr.addQuery('account', 'IN', accountSysIds.join(','));
            } else {
                // No matching accounts found, return empty result
                return [];
            }
        }
        
        // Add state filter if provided
        if (state) {
            gr.addQuery('state', state);
        }
        
        // Limit results to prevent timeout
        gr.setLimit(50);
        gr.query();
        
        while (gr.next()) {
            orders.push({
                sys_id: gr.getUniqueValue(),
                number: gr.getValue('number'),
                state: gr.getValue('state'),
                order_date: gr.getDisplayValue('order_date'),
                short_description: gr.getValue('short_description'),
                total_amount_v2: gr.getValue('total_amount_v2'),
                account: gr.getValue('account')
            });
        }
        
        return orders;
    } catch (error) {
        throw new Error('Failed to query orders: ' + error.toString());
    }
}

function queryAccount(accountSysId) {
    try {
        if (!accountSysId) return null;
        
        const gr = new GlideRecord('customer_account');
        gr.get(accountSysId);
        if (gr.isValidRecord()) {
            return {
                sys_id: gr.getUniqueValue(),
                name: gr.getValue('name'),
                state: gr.getValue('state'),
                city: gr.getValue('city'),
                country: gr.getValue('country')
            };
        }
        return null;
    } catch (error) {
        gs.warn('Failed to query account ' + accountSysId + ': ' + error.toString());
        return null;
    }
}

function queryOrderLineItems(orderSysId) {
    try {
        const lineItems = [];
        const gr = new GlideRecord('sn_ind_tmt_orm_order_line_item');
        gr.addQuery('order', orderSysId);
        gr.setLimit(100);
        gr.query();
        
        while (gr.next()) {
            lineItems.push({
                sys_id: gr.getUniqueValue(),
                number: gr.getValue('number'),
                short_description: gr.getValue('short_description'),
                quantity: gr.getValue('quantity'),
                state: gr.getValue('state'),
                unit_price: gr.getValue('unit_price'),
                total_one_time_price: gr.getValue('total_one_time_price')
            });
        }
        
        return lineItems;
    } catch (error) {
        gs.warn('Failed to query line items for order ' + orderSysId + ': ' + error.toString());
        return [];
    }
}

function queryOrderTasks(orderSysId) {
    try {
        const tasks = [];
        const gr = new GlideRecord('sn_ind_tmt_orm_order_task');
        
        // First, we need to find the order line items for this order
        const lineItemGr = new GlideRecord('sn_ind_tmt_orm_order_line_item');
        lineItemGr.addQuery('order', orderSysId);
        lineItemGr.query();
        
        const lineItemSysIds = [];
        while (lineItemGr.next()) {
            lineItemSysIds.push(lineItemGr.getUniqueValue());
        }
        
        // Now query tasks related to these line items
        if (lineItemSysIds.length > 0) {
            gr.addQuery('order_line_item', 'IN', lineItemSysIds.join(','));
            gr.setLimit(100);
            gr.query();
            
            while (gr.next()) {
                const task = {
                    sys_id: gr.getUniqueValue(),
                    number: gr.getValue('number'),
                    short_description: gr.getValue('short_description'),
                    state: gr.getDisplayValue('state'),
                    priority: gr.getDisplayValue('priority'),
                    assigned_to: null
                };
                
                // Get assigned user info if available
                const assignedToSysId = gr.getValue('assigned_to');
                if (assignedToSysId) {
                    const userGr = new GlideRecord('sys_user');
                    userGr.get(assignedToSysId);
                    if (userGr.isValidRecord()) {
                        task.assigned_to = {
                            sys_id: userGr.getUniqueValue(),
                            name: userGr.getValue('name'),
                            email: userGr.getValue('email')
                        };
                    }
                }
                
                tasks.push(task);
            }
        }
        
        return tasks;
    } catch (error) {
        gs.warn('Failed to query tasks for order ' + orderSysId + ': ' + error.toString());
        return [];
    }
}