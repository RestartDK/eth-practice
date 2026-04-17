// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

error EmptyValue();
error EventInactive();
error EventSoldOut();
error InvalidEvent();
error InvalidPrice();
error InvalidRecipient();
error InvalidStartTime();
error InvalidTicket();
error ListingNotActive();
error NotAllowed();
error PaymentTransferFailed();
error RefundFailed();
error TicketAlreadyListed();
error TicketNotOwner();
error Unauthorized();
error WrongPayment(uint256 expected, uint256 received);

contract Ticketing {
    struct EventDetails {
        uint256 id;
        string name;
        string venue;
        uint64 startsAt;
        uint256 priceWei;
        uint256 totalTickets;
        uint256 ticketsSold;
        bool active;
    }

    struct Ticket {
        uint256 id;
        uint256 eventId;
        address owner;
        bool listed;
        uint256 listingPriceWei;
        bool exists;
    }

    struct TicketView {
        uint256 ticketId;
        uint256 eventId;
        string eventName;
        address owner;
        bool listed;
        uint256 listingPriceWei;
    }

    event EventCreated(
        uint256 indexed eventId,
        string name,
        string venue,
        uint64 startsAt,
        uint256 priceWei,
        uint256 totalTickets
    );
    event EventStatusUpdated(uint256 indexed eventId, bool active);
    event TicketPurchased(address indexed buyer, uint256 indexed ticketId, uint256 indexed eventId);
    event TicketTransferred(uint256 indexed ticketId, address indexed from, address indexed to);
    event TicketListed(uint256 indexed ticketId, uint256 indexed eventId, uint256 askingPriceWei);
    event TicketListingCancelled(uint256 indexed ticketId);
    event TicketResold(
        uint256 indexed ticketId,
        address indexed seller,
        address indexed buyer,
        uint256 salePriceWei
    );
    event Withdrawal(address indexed recipient, uint256 amountWei);

    address public immutable admin;

    uint256 private nextEventId;
    uint256 private nextTicketId;

    mapping(uint256 => EventDetails) private eventsById;
    mapping(uint256 => Ticket) private ticketsById;

    modifier onlyAdmin() {
        if (msg.sender != admin) revert Unauthorized();
        _;
    }

    constructor() {
        admin = msg.sender;
    }

    /// @notice Creates a new event offering tickets for sale.
    function createEvent(
        string calldata name,
        string calldata venue,
        uint64 startsAt,
        uint256 priceWei,
        uint256 totalTickets
    ) external onlyAdmin returns (uint256 eventId) {
        if (bytes(name).length == 0 || bytes(venue).length == 0) revert EmptyValue();
        if (startsAt <= block.timestamp) revert InvalidStartTime();
        if (priceWei == 0) revert InvalidPrice();
        if (totalTickets == 0) revert EmptyValue();

        eventId = nextEventId;
        nextEventId++;

        eventsById[eventId] = EventDetails({
            id: eventId,
            name: name,
            venue: venue,
            startsAt: startsAt,
            priceWei: priceWei,
            totalTickets: totalTickets,
            ticketsSold: 0,
            active: true
        });

        emit EventCreated(eventId, name, venue, startsAt, priceWei, totalTickets);
    }

    /// @notice Toggles whether an event can still sell new primary tickets.
    function setEventActive(uint256 eventId, bool active) external onlyAdmin {
        EventDetails storage eventDetails = _getEvent(eventId);
        eventDetails.active = active;

        emit EventStatusUpdated(eventId, active);
    }

    /// @notice Buys a new ticket directly from the event offering.
    function purchaseTicket(uint256 eventId) external payable returns (uint256 ticketId) {
        EventDetails storage eventDetails = _getEvent(eventId);

        if (!eventDetails.active) revert EventInactive();
        if (eventDetails.ticketsSold >= eventDetails.totalTickets) revert EventSoldOut();
        if (msg.value < eventDetails.priceWei) revert WrongPayment(eventDetails.priceWei, msg.value);

        ticketId = _mintTicket(eventId, msg.sender);

        uint256 refund = msg.value - eventDetails.priceWei;
        if (refund > 0) {
            (bool refunded, ) = payable(msg.sender).call{value: refund}("");
            if (!refunded) revert RefundFailed();
        }

        emit TicketPurchased(msg.sender, ticketId, eventId);
    }

    /// @notice Transfers a ticket to another address and clears any active listing.
    function transferTicket(uint256 ticketId, address to) external {
        if (to == address(0) || to == msg.sender) revert InvalidRecipient();

        Ticket storage ticket = _getOwnedTicket(ticketId, msg.sender);
        ticket.owner = to;
        ticket.listed = false;
        ticket.listingPriceWei = 0;

        emit TicketTransferred(ticketId, msg.sender, to);
    }

    /// @notice Lists a ticket for secondary sale.
    function listTicket(uint256 ticketId, uint256 askingPriceWei) external {
        if (askingPriceWei == 0) revert InvalidPrice();

        Ticket storage ticket = _getOwnedTicket(ticketId, msg.sender);
        if (ticket.listed) revert TicketAlreadyListed();

        ticket.listed = true;
        ticket.listingPriceWei = askingPriceWei;

        emit TicketListed(ticketId, ticket.eventId, askingPriceWei);
    }

    /// @notice Cancels an existing secondary market listing.
    function cancelListing(uint256 ticketId) external {
        Ticket storage ticket = _getOwnedTicket(ticketId, msg.sender);
        if (!ticket.listed) revert ListingNotActive();

        ticket.listed = false;
        ticket.listingPriceWei = 0;

        emit TicketListingCancelled(ticketId);
    }

    /// @notice Buys a ticket from another user through an on-chain resale.
    function purchaseListedTicket(uint256 ticketId) external payable {
        Ticket storage ticket = _getTicket(ticketId);
        if (!ticket.listed) revert ListingNotActive();
        if (ticket.owner == msg.sender) revert NotAllowed();
        if (msg.value < ticket.listingPriceWei) {
            revert WrongPayment(ticket.listingPriceWei, msg.value);
        }

        address seller = ticket.owner;
        uint256 salePriceWei = ticket.listingPriceWei;

        ticket.owner = msg.sender;
        ticket.listed = false;
        ticket.listingPriceWei = 0;

        (bool paid, ) = payable(seller).call{value: salePriceWei}("");
        if (!paid) revert PaymentTransferFailed();

        uint256 refund = msg.value - salePriceWei;
        if (refund > 0) {
            (bool refunded, ) = payable(msg.sender).call{value: refund}("");
            if (!refunded) revert RefundFailed();
        }

        emit TicketResold(ticketId, seller, msg.sender, salePriceWei);
    }

    /// @notice Withdraws collected primary sale revenue.
    function withdraw(address payable recipient) external onlyAdmin {
        uint256 balance = address(this).balance;
        (bool sent, ) = recipient.call{value: balance}("");
        if (!sent) revert PaymentTransferFailed();

        emit Withdrawal(recipient, balance);
    }

    /// @notice Returns every event for the frontend catalog.
    function getEvents() external view returns (EventDetails[] memory eventList) {
        eventList = new EventDetails[](nextEventId);
        for (uint256 i = 0; i < nextEventId; i++) {
            eventList[i] = eventsById[i];
        }
    }

    /// @notice Returns one event by id.
    function getEvent(uint256 eventId) external view returns (EventDetails memory) {
        return _getEvent(eventId);
    }

    /// @notice Returns every ticket owned by a given address.
    function getOwnedTickets(address owner) external view returns (TicketView[] memory ownedTickets) {
        uint256 ownedCount;

        for (uint256 i = 0; i < nextTicketId; i++) {
            if (ticketsById[i].exists && ticketsById[i].owner == owner) {
                ownedCount++;
            }
        }

        ownedTickets = new TicketView[](ownedCount);
        uint256 insertIndex;

        for (uint256 i = 0; i < nextTicketId; i++) {
            Ticket storage ticket = ticketsById[i];
            if (ticket.exists && ticket.owner == owner) {
                ownedTickets[insertIndex] = _ticketToView(ticket);
                insertIndex++;
            }
        }
    }

    /// @notice Returns all actively listed tickets.
    function getActiveListings() external view returns (TicketView[] memory listings) {
        uint256 listingCount;

        for (uint256 i = 0; i < nextTicketId; i++) {
            if (ticketsById[i].exists && ticketsById[i].listed) {
                listingCount++;
            }
        }

        listings = new TicketView[](listingCount);
        uint256 insertIndex;

        for (uint256 i = 0; i < nextTicketId; i++) {
            Ticket storage ticket = ticketsById[i];
            if (ticket.exists && ticket.listed) {
                listings[insertIndex] = _ticketToView(ticket);
                insertIndex++;
            }
        }
    }

    /// @notice Returns one ticket with its event name.
    function getTicket(uint256 ticketId) external view returns (TicketView memory) {
        return _ticketToView(_getTicket(ticketId));
    }

    function _mintTicket(uint256 eventId, address owner) private returns (uint256 ticketId) {
        EventDetails storage eventDetails = eventsById[eventId];
        eventDetails.ticketsSold += 1;

        ticketId = nextTicketId;
        nextTicketId++;

        ticketsById[ticketId] = Ticket({
            id: ticketId,
            eventId: eventId,
            owner: owner,
            listed: false,
            listingPriceWei: 0,
            exists: true
        });
    }

    function _ticketToView(Ticket storage ticket) private view returns (TicketView memory) {
        EventDetails storage eventDetails = eventsById[ticket.eventId];

        return TicketView({
            ticketId: ticket.id,
            eventId: ticket.eventId,
            eventName: eventDetails.name,
            owner: ticket.owner,
            listed: ticket.listed,
            listingPriceWei: ticket.listingPriceWei
        });
    }

    function _getEvent(uint256 eventId) private view returns (EventDetails storage eventDetails) {
        if (eventId >= nextEventId) revert InvalidEvent();
        eventDetails = eventsById[eventId];
    }

    function _getTicket(uint256 ticketId) private view returns (Ticket storage ticket) {
        ticket = ticketsById[ticketId];
        if (!ticket.exists) revert InvalidTicket();
    }

    function _getOwnedTicket(uint256 ticketId, address owner) private view returns (Ticket storage ticket) {
        ticket = _getTicket(ticketId);
        if (ticket.owner != owner) revert TicketNotOwner();
    }
}
