#!/usr/bin/env bash
set -euo pipefail

REGION="${AWS_REGION:-us-east-1}"
CLUSTER="${ECS_CLUSTER:?ECS_CLUSTER is required}"
SERVICE="${ECS_SERVICE:?ECS_SERVICE is required}"
CONTAINER="${ECS_CONTAINER:-${CONTAINER_NAME:?ECS_CONTAINER or CONTAINER_NAME is required}}"

MANIFEST="${ENV_MANIFEST:-scripts/env-manifest.json}"
SECRET_ARN="${ECS_SECRET_ARN:?ECS_SECRET_ARN is required}"

TEMP_DIR=$(mktemp -d)
trap 'rm -rf "$TEMP_DIR"' EXIT

TASK_JSON="$TEMP_DIR/task.json"
UPDATED_JSON="$TEMP_DIR/task-updated.json"
SECRET_JSON="$TEMP_DIR/secret.json"
SECRET_KEYS_JSON="$TEMP_DIR/secret-keys.json"

echo "=========================================="
echo " Muhnro ECS Secrets Synchronization"
echo "=========================================="
echo "Region:    $REGION"
echo "Cluster:   $CLUSTER"
echo "Service:   $SERVICE"
echo "Container: $CONTAINER"
echo "Manifest:  $MANIFEST"
echo

for cmd in aws jq; do
  command -v "$cmd" >/dev/null 2>&1 || {
    echo "ERROR: $cmd is required."
    exit 1
  }
done

[[ -f "$MANIFEST" ]] || {
  echo "ERROR: Manifest not found: $MANIFEST"
  exit 1
}

jq -e '
  (.variables | type == "array") and
  (.variables | length > 0) and
  (.variables | all(
    type == "string" and
    test("^[A-Za-z_][A-Za-z0-9_]*$")
  )) and
  ((.variables | unique | length) == (.variables | length))
' "$MANIFEST" >/dev/null || {
  echo "ERROR: Invalid variables array or duplicate entries."
  exit 1
}

echo "Fetching Secrets Manager key names..."

aws secretsmanager get-secret-value \
  --secret-id "$SECRET_ARN" \
  --region "$REGION" \
  --query SecretString \
  --output text > "$SECRET_JSON"

jq -e 'type == "object"' "$SECRET_JSON" >/dev/null || {
  echo "ERROR: SecretString must contain a JSON object."
  exit 1
}

jq -n \
  --slurpfile manifest "$MANIFEST" \
  --slurpfile secret "$SECRET_JSON" '
  [
    $manifest[0].variables[]
    | . as $key
    | select(
        $key != "AWS_ACCESS_KEY_ID" and
        $key != "AWS_SECRET_ACCESS_KEY"
      )
    | select($secret[0] | has($key))
  ]
  | unique
' > "$SECRET_KEYS_JSON"

SECRET_COUNT=$(jq 'length' "$SECRET_KEYS_JSON")

if [[ "$SECRET_COUNT" -eq 0 ]]; then
  echo "ERROR: No manifest variables were found in Secrets Manager."
  exit 1
fi

echo "Secret mappings found: $SECRET_COUNT"

UNMAPPED=$(jq -r --slurpfile manifest "$MANIFEST" 'keys - $manifest[0].variables | .[]' "$SECRET_JSON")

if [[ -n "$UNMAPPED" ]]; then
  echo
  echo "WARNING: These keys exist in Secrets Manager but are not in $MANIFEST, so they will NOT be injected:"
  while IFS= read -r key; do
    echo "  $key"
    if [[ -n "${GITHUB_ACTIONS:-}" ]]; then
      echo "::warning title=Secret not injected::$key is in Secrets Manager but missing from $MANIFEST"
    fi
  done <<< "$UNMAPPED"
  echo
fi

echo "Fetching current ECS task definition..."

TASK_DEF=$(aws ecs describe-services \
  --cluster "$CLUSTER" \
  --services "$SERVICE" \
  --region "$REGION" \
  --query 'services[0].taskDefinition' \
  --output text)

if [[ -z "$TASK_DEF" || "$TASK_DEF" == "None" ]]; then
  echo "ERROR: Could not find task definition for $SERVICE."
  exit 1
fi

echo "Current task definition: $TASK_DEF"

aws ecs describe-task-definition \
  --task-definition "$TASK_DEF" \
  --region "$REGION" \
  --query taskDefinition \
  --output json > "$TASK_JSON"

jq -e --arg name "$CONTAINER" \
  '.containerDefinitions[] | select(.name == $name)' \
  "$TASK_JSON" >/dev/null || {
    echo "ERROR: Container $CONTAINER not found in $TASK_DEF."
    exit 1
  }

MISSING=$(jq -r \
  --arg arn "$SECRET_ARN" \
  --arg container "$CONTAINER" \
  --slurpfile secret "$SECRET_JSON" \
  --slurpfile task "$TASK_JSON" '
  .required
  - ($secret[0] | with_entries(select(.value | tostring | test("\\S"))) | keys)
  - [$task[0].containerDefinitions[]
      | select(.name == $container)
      | (.environment // [])[].name]
  - [$task[0].containerDefinitions[]
      | select(.name == $container)
      | (.secrets // [])[]
      | select(.valueFrom | startswith($arn) | not)
      | .name]
  | .[]
' "$MANIFEST")

if [[ -n "$MISSING" ]]; then
  echo "ERROR: The server needs these, but $SERVICE does not have them:"
  while IFS= read -r key; do
    echo "  $key"
  done <<< "$MISSING"
  exit 1
fi

echo "Preparing updated task definition..."

jq \
  --arg arn "$SECRET_ARN" \
  --arg container "$CONTAINER" \
  --slurpfile keys "$SECRET_KEYS_JSON" '
  ($keys[0]) as $secret_keys |

  del(
    .taskDefinitionArn,
    .revision,
    .status,
    .requiresAttributes,
    .compatibilities,
    .registeredAt,
    .registeredBy,
    .deregisteredAt
  ) |

  .containerDefinitions |= map(
    if .name == $container then

      .environment = (
        (.environment // [])
        | map(
            select(
              .name as $name |
              ($secret_keys | index($name)) == null
            )
          )
      ) |

      .secrets = (
        [
          (.secrets // [])[]
          | select(.valueFrom | startswith($arn) | not)
          | select(.name as $name | ($secret_keys | index($name)) == null)
        ]
        + ($secret_keys | map({
            name: .,
            valueFrom: ($arn + ":" + . + "::")
          }))
      )

    else . end
  )
' "$TASK_JSON" > "$UPDATED_JSON"

echo "Registering synchronized task definition..."

NEW_TASK_DEF=$(aws ecs register-task-definition \
  --cli-input-json "file://$UPDATED_JSON" \
  --region "$REGION" \
  --query 'taskDefinition.taskDefinitionArn' \
  --output text)

echo "Registered: $NEW_TASK_DEF"

if [[ -n "${GITHUB_ENV:-}" ]]; then
  echo "SYNCED_TASK_DEF_ARN=$NEW_TASK_DEF" >> "$GITHUB_ENV"
fi

echo
echo "Secret mappings configured: $SECRET_COUNT"
echo "Task definition: $NEW_TASK_DEF"
echo "No ECS deployment performed."
