<?php

declare(strict_types=1);

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Realtime Event broadcasted over Private Channel (`scholyx.student.{accountId}`)
 * for Exam Started, Exam Submitted, Answer Saved, Learning Path Generated, and Payment Confirmed.
 */
final class ScholyxRealtimeEvent implements ShouldBroadcastNow
{
    use Dispatchable;
    use InteractsWithSockets;

    /**
     * @param array<string, mixed> $payload
     */
    public function __construct(
        public readonly string $accountId,
        public readonly string $eventType,
        public readonly array $payload = []
    ) {
    }

    /**
     * @return array<int, Channel>
     */
    public function broadcastOn(): array
    {
        return [
            new PrivateChannel('scholyx.student.' . $this->accountId),
        ];
    }

    public function broadcastAs(): string
    {
        return 'scholyx.' . $this->eventType;
    }

    /**
     * @return array<string, mixed>
     */
    public function broadcastWith(): array
    {
        return [
            'event' => $this->eventType,
            'timestamp' => gmdate('Y-m-d\TH:i:s.v\Z'),
            'data' => $this->payload,
        ];
    }
}
