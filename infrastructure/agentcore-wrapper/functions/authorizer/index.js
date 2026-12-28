const { CognitoIdentityProviderClient, AdminListGroupsForUserCommand } = require('@aws-sdk/client-cognito-identity-provider');
const jwt = require('jsonwebtoken');
const jwksClient = require('jwks-rsa');

const cognitoClient = new CognitoIdentityProviderClient({ region: process.env.AWS_REGION || 'ca-central-1' });
const USER_POOL_ID = process.env.USER_POOL_ID || '';
const AWS_REGION = process.env.AWS_REGION || 'ca-central-1';

const jwksUri = `https://cognito-idp.${AWS_REGION}.amazonaws.com/${USER_POOL_ID}/.well-known/jwks.json`;
const jwks = jwksClient({ jwksUri, cache: true, cacheMaxAge: 600000 });

exports.handler = async (event, context) => {
  const requestId = context.awsRequestId;

  try {
    const token = extractToken(event.authorizationToken);
    if (!token) throw new Error('Unauthorized');

    const decoded = jwt.decode(token, { complete: true });
    if (!decoded || typeof decoded === 'string') throw new Error('Unauthorized');

    const signingKey = await getSigningKey(decoded.header.kid);
    
    const payload = jwt.verify(token, signingKey, {
      algorithms: ['RS256'],
      issuer: `https://cognito-idp.${AWS_REGION}.amazonaws.com/${USER_POOL_ID}`
    });

    const username = payload['cognito:username'];
    const userId = payload.sub;
    const email = payload.email || '';
    
    const groups = await getUserGroups(username);

    return generatePolicy(userId, 'Allow', event.methodArn, { userId, email, groups });
  } catch (error) {
    console.error('Auth failed:', error);
    throw new Error('Unauthorized');
  }
};

function extractToken(authHeader) {
  if (!authHeader) return null;
  const parts = authHeader.split(' ');
  return parts.length === 2 && parts[0].toLowerCase() === 'bearer' ? parts[1] : authHeader;
}

function getSigningKey(kid) {
  return new Promise((resolve, reject) => {
    jwks.getSigningKey(kid, (err, key) => {
      if (err || !key) return reject(new Error('Failed to fetch signing key'));
      resolve(key.getPublicKey());
    });
  });
}

async function getUserGroups(username) {
  try {
    const response = await cognitoClient.send(new AdminListGroupsForUserCommand({
      UserPoolId: USER_POOL_ID,
      Username: username
    }));
    return response.Groups?.map(g => g.GroupName).filter(Boolean) || [];
  } catch (error) {
    console.error('Error fetching groups:', error);
    return [];
  }
}

function generatePolicy(principalId, effect, resource, context) {
  return {
    principalId,
    policyDocument: {
      Version: '2012-10-17',
      Statement: [{
        Action: 'execute-api:Invoke',
        Effect: effect,
        Resource: resource
      }]
    },
    context: {
      userId: context.userId,
      email: context.email,
      permissionGroups: JSON.stringify(context.groups)
    }
  };
}
